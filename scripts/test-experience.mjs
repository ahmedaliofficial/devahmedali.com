import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = process.env.TEST_BASE_URL || 'http://localhost:3000'
const output = 'test-results/experience'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-webgl', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'no-preference' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/*googletagmanager.com/**', (route) => route.abort())
await page.addInitScript(() => {
  // Read the camera sent to the shader independently of the story captions and scroll state.
  const gl = WebGL2RenderingContext.prototype
  const getUniform = gl.getUniformLocation
  const upload = gl.uniformMatrix4fv
  const views = new WeakSet()
  gl.getUniformLocation = function (program, name) {
    const location = getUniform.call(this, program, name)
    if (location && name === 'viewMatrix') views.add(location)
    return location
  }
  gl.uniformMatrix4fv = function (location, transpose, m, ...extra) {
    if (views.has(location)) this.canvas.__testCameraZ = -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14])
    return upload.call(this, location, transpose, m, ...extra)
  }
})
const shot = (name) => page.screenshot({ path: output + '/' + name + '.png' })
const wait = (ms) => page.waitForTimeout(ms)
const waitForPosition = async (visitor, target) => {
  try {
    await visitor.waitForFunction((y) => Math.abs(scrollY - y) <= 1 && !document.documentElement.classList.contains('lenis-scrolling'), target, { timeout: 3500 })
  } catch (error) {
    throw new Error('Wheel expected ' + target + 'px and stopped at ' + (await visitor.evaluate(() => scrollY)) + 'px', { cause: error })
  }
}
async function wheelAndSettle(visitor, distance) {
  const target = await visitor.evaluate((dy) => Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, scrollY + dy)), distance)
  await visitor.mouse.wheel(0, distance)
  await waitForPosition(visitor, target)
}
async function trackWheelFrames(visitor, includeReel = false) {
  return visitor.evaluateHandle((observeReel) => {
    const samples = [{ t: performance.now(), y: scrollY }]
    const wheels = []
    const line = observeReel && document.querySelector('.film-ink path')
    const reel = observeReel && document.querySelector('.film-reel-frame')
    const work = observeReel && document.querySelector('#selected-work')
    let raf = 0
    const capture = (now) => {
      const sample = { t: now, y: scrollY }
      if (observeReel) {
        sample.offset = Number(getComputedStyle(line).strokeDashoffset.match(/[-.\d]+/)[0])
        sample.width = reel.getBoundingClientRect().width
        sample.anchor = scrollY + work.getBoundingClientRect().top
        sample.pageHeight = document.documentElement.scrollHeight
      }
      samples.push(sample)
      raf = requestAnimationFrame(capture)
    }
    const wheel = (event) => wheels.push({ t: performance.now(), delta: event.deltaY })
    window.addEventListener('wheel', wheel, { passive: true, capture: true })
    raf = requestAnimationFrame(capture)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('wheel', wheel, true)
      return { samples, wheels }
    }
  }, includeReel)
}
async function verifyReelSweep(visitor) {
  const { top, height, vh } = await visitor.locator('.film-ink').evaluate((ink) => {
    const r = ink.getBoundingClientRect()
    return { top: r.top + scrollY, height: r.height, vh: innerHeight }
  })
  const move = async (fraction) => {
    const target = Math.round(top + height * fraction - vh * 0.77)
    const distance = target - (await visitor.evaluate(() => scrollY))
    await wheelAndSettle(visitor, distance)
    await visitor.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
  const state = () =>
    visitor.evaluate(() => ({
      offset: Number(getComputedStyle(document.querySelector('.film-ink path')).strokeDashoffset.match(/[-.\d]+/)[0]),
      width: document.querySelector('.film-reel-frame').getBoundingClientRect().width,
    }))
  await move(0.09)
  const marks = [await state()]
  const forward = await trackWheelFrames(visitor, true)
  for (const fraction of [0.29, 0.49, 0.69, 0.89]) {
    await move(fraction)
    marks.push(await state())
  }
  const { samples } = await forward.evaluate((finish) => finish())
  await forward.dispose()
  const frames = samples.filter((frame) => frame.width !== undefined)
  const first = frames[0]
  assert.ok(frames.length > 12 && marks.every((m, i) => !i || m.offset < marks[i - 1].offset - 0.015), 'The visible line advances throughout each part of the reel')
  assert.ok(marks.at(-1).width > marks[0].width * 1.2, 'Displayed reel width expands from its preview size')
  assert.ok(
    frames.every((m, i) => !i || (m.offset <= frames[i - 1].offset + 0.002 && m.width >= frames[i - 1].width - 0.5 && m.y >= frames[i - 1].y - 0.5)),
    'Line, reel and document advance without backwards wobble'
  )
  assert.ok(
    frames.every((m) => Math.abs(m.anchor - first.anchor) < 2 && Math.abs(m.pageHeight - first.pageHeight) < 2),
    'Reel expansion keeps document height and the work anchor fixed'
  )
  await move(0.49)
  const back = await state()
  assert.ok(Math.abs(back.offset - marks[2].offset) < 0.008 && Math.abs(back.width - marks[2].width) < 2, 'Reverse scrolling restores the same visible stroke and reel size')
}
async function wheelStage(visitor, selector, stageSelector, fraction) {
  const distance = await visitor.locator(selector).evaluate(
    (section, { stageSelector, fraction }) => {
      const stage = section.querySelector(stageSelector)
      const pinnedTop = parseFloat(getComputedStyle(stage).top) || 0
      return Math.round(section.getBoundingClientRect().top - pinnedTop + (section.offsetHeight - stage.offsetHeight) * fraction)
    },
    { stageSelector, fraction }
  )
  await wheelAndSettle(visitor, distance)
  await visitor.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}
async function verifyWorkGallery(visitor, { screenshots = false } = {}) {
  const projects = [
    { slug: 'trackhrs', name: 'TrackHRS', image: '/images/work/trackhrs-mockup.webp' },
    { slug: 'agentx', name: 'AgentX', image: '/images/work/agentx-mockup.webp' },
    { slug: 'hysab-kytab', name: 'Hysab Kytab', image: '/images/work/hysab-official.webp' },
  ]
  const gallery = visitor.locator('#selected-work')
  assert.equal(await gallery.locator('article').count(), projects.length, 'The gallery presents all three selected projects')

  for (const project of projects) {
    const article = gallery.locator('#project-' + project.slug)
    assert.equal(await article.count(), 1, project.name + ' keeps its shareable anchor')
    const visualLink = article.getByRole('link', { name: `Explore the ${project.name} case study`, exact: true })
    const titleLink = article.getByRole('link', { name: project.name, exact: true })
    assert.equal(await visualLink.getAttribute('href'), '/work/' + project.slug, project.name + ' image opens the matching case study')
    assert.equal(await titleLink.getAttribute('href'), '/work/' + project.slug, project.name + ' title opens the matching case study')
    const image = article.getByRole('img')
    assert.equal(await image.count(), 1, project.name + ' has one descriptive product image')
    assert.ok((await image.getAttribute('alt'))?.trim(), project.name + ' image has alternative text')
    assert.ok(decodeURIComponent(await image.getAttribute('src')).includes(project.image), project.name + ' uses its own product artwork')

    const destination = new URL(url)
    destination.hash = 'project-' + project.slug
    await visitor.goto(destination.href)
    await visitor.waitForFunction((id) => {
      const bounds = document.getElementById(id).getBoundingClientRect()
      return location.hash === '#' + id && bounds.top >= -1 && bounds.top < innerHeight * 0.75
    }, 'project-' + project.slug)
    await image.evaluate((element) => element.decode())
    assert.ok(await image.evaluate((element) => element.complete && element.naturalWidth > 0), project.name + ' artwork loads after anchor navigation')

    await visualLink.focus()
    assert.ok(await visualLink.evaluate((element) => document.activeElement === element && !element.closest('[inert]')), project.name + ' image link accepts keyboard focus')
    await visitor.keyboard.press('Tab')
    assert.ok(
      await titleLink.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return document.activeElement === element && !element.closest('[inert]') && bounds.top >= 0 && bounds.bottom <= innerHeight
      }),
      project.name + ' title follows its image in the keyboard order and remains on screen'
    )

    assert.ok(
      await gallery.evaluate((element) => {
        const width = document.documentElement.clientWidth
        return (
          document.documentElement.scrollWidth <= width + 1 &&
          [...element.querySelectorAll('article')].every((article) => {
            const bounds = article.getBoundingClientRect()
            return bounds.left >= -1 && bounds.right <= width + 1
          })
        )
      }),
      'Gallery and page stay within the viewport at ' + visitor.viewportSize().width + 'px'
    )
    if (screenshots) await visitor.screenshot({ path: output + '/project-' + project.slug + '.png' })
  }
}
async function flyTo(visitor, leg, fraction) {
  const split = await visitor.locator('#flight').evaluate((section) => {
    const stage = section.querySelector('.film-viewport')
    return (2.7 * stage.offsetHeight) / (section.offsetHeight - stage.offsetHeight)
  })
  const p = leg === 'approach' ? split * fraction : split + (1 - split) * fraction
  await wheelStage(visitor, '#flight', '.film-viewport', p)
}
async function waitForFlightRenderer(visitor) {
  try {
    await visitor.locator('#flight [data-renderer="webgl"]').waitFor({ timeout: 20000 })
  } catch (error) {
    const details = await visitor.locator('#flight').evaluate((el) => {
      const stage = el.querySelector('.film-stage'),
        canvas = el.querySelector('canvas')
      return {
        y: scrollY,
        top: el.getBoundingClientRect().top,
        height: el.offsetHeight,
        stageTop: stage.getBoundingClientRect().top,
        stageHeight: stage.offsetHeight,
        dataset: { ...el.dataset },
        renderers: [...el.querySelectorAll('[data-renderer]')].map((node) => node.dataset.renderer),
        canvas: canvas && [canvas.width, canvas.height, getComputedStyle(canvas).visibility],
      }
    })
    throw new Error('Closing WebGL scene did not become visible. ' + JSON.stringify(details), { cause: error })
  }
}
async function verifyArchitecture(visitor) {
  const overlay = visitor.locator('#flight .film-screen #architecture')
  assert.equal(await overlay.count(), 1, 'Architecture continues inside the existing closing scene')
  assert.equal(await overlay.locator('a,button,dialog').count(), 0, 'Architecture takes only scroll input')
  const canvas = await visitor.locator('#flight canvas').elementHandle()
  const screen = visitor.viewportSize()
  // The upper center stays clear of the lower captions, the fixed nav and the pause control.
  const frame = () => visitor.screenshot({ clip: { x: Math.round(screen.width * 0.2), y: Math.round(screen.height * 0.24), width: Math.round(screen.width * 0.6), height: Math.round(screen.height * 0.32) } })
  const screens = []
  const cameraDepths = []
  const stops = [
    ['journal', 0.08],
    ['partitions', 0.27],
    ['ingestion', 0.47],
    ['workers', 0.69],
    ['reporting', 0.91],
  ]
  for (const [index, [name, fraction]] of stops.entries()) {
    await flyTo(visitor, 'interior', fraction)
    await visitor.locator('#architecture[data-active="' + index + '"] [data-architecture-step="' + name + '"]').waitFor({ state: 'attached' })
    await visitor.locator('#flight [data-interior-scene="' + name + '"]').waitFor()
    assert.ok(await canvas.evaluate((el) => el.isConnected && document.querySelector('#flight canvas') === el), 'The same mounted Three.js canvas carries the visitor into each interior')
    screens.push(await frame())
    cameraDepths.push(await canvas.evaluate((el) => el.__testCameraZ ?? null))
  }
  if (await visitor.locator('#flight [data-renderer="webgl"]').count()) {
    assert.ok(
      cameraDepths.every((z, i) => Number.isFinite(z) && (!i || z < cameraDepths[i - 1] - 2)),
      'Actual WebGL camera travels through the five service rooms in depth: ' + cameraDepths
    )
  }
  const distances = await Promise.all(screens.slice(1).map((f, i) => pixelDifference(screens[i], f)))
  assert.ok(
    distances.every((distance) => distance > 5),
    'Five interior legs produce distinct rendered views away from the caption overlay: ' + distances
  )
  await flyTo(visitor, 'interior', 0.47)
  assert.ok((await pixelDifference(screens[2], await frame())) < Math.max(0.9, Math.min(...distances) * 0.32), 'Returning to the middle interior retraces the same 3D camera view')
  await canvas.dispose()
}
const scrub = async (selector, p) => {
  await page.locator(selector).evaluate((el, v) => {
    const stage = el.querySelector('.film-viewport')
    const top = el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(stage).top) || 0)
    scrollTo({ top: top + (el.offsetHeight - stage.offsetHeight) * v, behavior: 'instant' })
  }, p)
  await wait(350)
}
async function framePixels(screenshot) {
  return page.evaluate(async (src) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + src
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 48
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, 64, 48)
    return Array.from(ctx.getImageData(0, 0, 64, 48).data)
  }, screenshot.toString('base64'))
}
async function pixelDifference(a, b) {
  const [first, second] = await Promise.all([framePixels(a), framePixels(b)])
  let total = 0
  for (let i = 0; i < first.length; i++) if (i % 4 !== 3) total += Math.abs(first[i] - second[i])
  return total / (64 * 48 * 3)
}
async function meanObjectColor(screenshot) {
  const pixels = await framePixels(screenshot)
  const rgb = [0, 0, 0]
  let count = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const color = pixels.slice(i, i + 3)
    if (Math.max(...color) < 70 || Math.max(...color) - Math.min(...color) < 22) continue
    color.forEach((value, channel) => {
      rgb[channel] += value
    })
    count++
  }
  assert.ok(count > 15, 'Rendered object contains visible colored pixels')
  return rgb.map((sum) => Math.round(sum / count))
}
async function verifyScrollAutoplay() {
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  try {
    const visitor = await fresh.newPage()
    const cdp = await fresh.newCDPSession(visitor)
    // Normal Playwright JS evaluations request a user gesture in Chromium. Keep this visit genuinely unactivated.
    const inspect = async (expression) => {
      const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, userGesture: false })
      assert.ok(!exceptionDetails, 'Read state from the fresh browsing context')
      return result.value
    }
    await visitor.route('**/*googletagmanager.com/**', (route) => route.abort())
    await visitor.goto(url)
    await visitor.waitForTimeout(650)
    assert.equal(await inspect('navigator.userActivation.hasBeenActive'), false)
    assert.ok(await inspect("(() => { const c = document.querySelector('.film-reel-frame video'); return c.paused && c.currentTime === 0 && c.getBoundingClientRect().top >= innerHeight })()"), 'Offscreen reel is paused until it enters view')
    const target = await inspect("document.querySelector('#studio-reel').getBoundingClientRect().top + innerHeight * .52")
    await visitor.mouse.wheel(0, Math.round(target))
    const readVideo = () =>
      inspect(`(() => {
      const clip = document.querySelector('.film-reel-frame video')
      const rect = clip.getBoundingClientRect()
      return { time: clip.currentTime, playing: !clip.paused && clip.muted, visible: rect.top < innerHeight && rect.bottom > 0 }
    })()`)
    const first = await readVideo()
    let current = first
    for (let attempt = 0; attempt < 60; attempt++) {
      await visitor.waitForTimeout(150)
      current = await readVideo()
      if (current.visible && current.playing && Math.abs(current.time - first.time) > 0.18) break
    }
    assert.ok(current.visible && current.playing && Math.abs(current.time - first.time) > 0.18, 'Visible muted reel advances on native wheel input alone')
    assert.equal(await inspect('navigator.userActivation.hasBeenActive'), false, 'Preview plays on a fresh visit without user activation')
  } finally {
    await fresh.close()
  }
}
try {
  await verifyScrollAutoplay()
  await page.goto(url)
  const scene = page.locator('#opening [data-renderer="webgl"]')
  await scene.waitFor({ timeout: 30000 })
  await wait(1250)
  await shot('desktop-hero')
  assert.equal(await page.locator('h1').count(), 1)
  assert.doesNotMatch(await page.locator('main').innerText(), /\bfounder\b|product ownership/i)
  const frame = () => page.screenshot({ clip: { x: 340, y: 260, width: 720, height: 400 } })
  const idle = await frame()
  await wait(750)
  const opening = await frame()
  assert.ok((await pixelDifference(idle, opening)) > 2, 'Opening animation starts on arrival')
  const openingTravel = await page.locator('#opening').evaluate((el) => el.offsetHeight - el.querySelector('.film-viewport').offsetHeight)
  const firstWheel = Math.ceil(openingTravel * 0.065)
  await wheelAndSettle(page, firstWheel)
  const early = await frame()
  assert.ok((await pixelDifference(opening, early)) > 2 && (await page.evaluate(() => scrollY)) >= firstWheel - 2, 'First short wheel gesture advances the opening')
  await wheelAndSettle(page, Math.round(openingTravel * 0.26))
  const unfolded = await frame()
  assert.ok((await pixelDifference(early, unfolded)) > 7, 'The object visibly unfolds across the first third of the journey')
  await wheelAndSettle(page, Math.round(openingTravel * 0.52))
  const late = await frame()
  const colors = await Promise.all([meanObjectColor(opening), meanObjectColor(late)])
  const redBlueBalance = ([red, , blue]) => red - blue
  assert.ok(redBlueBalance(colors[0]) - redBlueBalance(colors[1]) > 40, 'The late scene shifts from warmer material colors toward cooler ones')
  assert.ok((await pixelDifference(unfolded, late)) > 11, 'Late camera passage has a clearly different composition')
  console.log('Sampled hero object color (opening, late scroll)', colors)
  const reel = page.locator('#studio-reel')
  const distanceToReel = await reel.evaluate((el) => el.getBoundingClientRect().top - innerHeight * 0.4)
  await wheelAndSettle(page, Math.round(distanceToReel))
  const width1 = await page.locator('.film-reel-frame').evaluate((el) => el.getBoundingClientRect().width)
  await shot('desktop-ink')
  await wheelAndSettle(page, 950)
  const width2 = await page.locator('.film-reel-frame').evaluate((el) => el.getBoundingClientRect().width)
  assert.ok(width2 > width1 * 1.5, 'Reel grows from an inset preview')
  const preview = page.locator('.film-reel-frame video')
  const playhead = await preview.evaluate((clip) => clip.currentTime)
  await page.waitForFunction(
    (previous) => {
      const clip = document.querySelector('.film-reel-frame video')
      return clip.muted && !clip.paused && Math.abs(clip.currentTime - previous) > 0.15
    },
    playhead,
    { timeout: 12000 }
  )
  await page.getByRole('link', { name: 'Expand selected work reel' }).click()
  await page.waitForFunction(() => document.querySelector('.film-player').open && document.querySelector('.film-player video').currentTime > 0.1)
  await shot('desktop-film')
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('.film-player video').evaluate((el) => el.paused))
  await verifyReelSweep(page)

  await scrub('#opening', 0)
  await scene.waitFor()
  await page.locator('#opening button[aria-label="Pause animation"]').click()
  await wait(500)
  assert.ok((await pixelDifference(await frame(), await frame())) < 0.5, 'Pause freezes actual scene pixels')
  const still = await frame()
  const notchTrace = await trackWheelFrames(page)
  await wheelAndSettle(page, firstWheel)
  const notch = await notchTrace.evaluate((finish) => finish())
  await notchTrace.dispose()
  const steps = notch.samples
    .slice(1)
    .map((sample, index) => sample.y - notch.samples[index].y)
    .filter((step) => step !== 0)
  assert.ok(notch.wheels.length === 1 && steps.length >= 6, 'A single wheel notch produces multiple displayed document positions')
  assert.ok(steps.every((step) => step > 0) && Math.max(...steps) < firstWheel * 0.48, 'The notch advances monotonically without a one-frame jump')
  const shortGesture = await frame()
  assert.ok((await pixelDifference(still, shortGesture)) > 2, 'A short wheel gesture visibly changes the paused view')
  await wheelAndSettle(page, Math.round(openingTravel * 0.26))
  assert.ok((await pixelDifference(shortGesture, await frame())) > 5, 'The first third changes with wheel input independently of idle animation')
  await shot('desktop-opening-travel')
  const reversal = await trackWheelFrames(page)
  const beforeTurn = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, 320)
  await page.waitForFunction((y) => scrollY > y + 35 && scrollY < y + 295, beforeTurn, { timeout: 1800 })
  await page.mouse.wheel(0, -Math.ceil(beforeTurn + 350))
  await waitForPosition(page, 0)
  const reversedInput = await reversal.evaluate((finish) => finish())
  await reversal.dispose()
  const turn = reversedInput.wheels.find((entry) => entry.delta < 0)
  const backing = reversedInput.samples.filter((entry, index, frames) => index > 0 && entry.t >= turn.t && entry.y < frames[index - 1].y)
  assert.ok(backing.length >= 5 && backing[0].t - turn.t < 180, 'An opposite wheel event promptly reverses the in-flight scroll across multiple frames')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    assert.ok(await page.locator('#experience-menu').evaluate((el) => el.contains(document.activeElement)))
  }
  await page.keyboard.press('Escape')
  await verifyWorkGallery(page, { screenshots: true })
  await flyTo(page, 'approach', 0.4)
  await waitForFlightRenderer(page)
  await page.locator('#flight button[aria-label="Pause animation"]').click()
  await wait(350)
  const before = await frame()
  await shot('flight-tunnel')
  await flyTo(page, 'approach', 0.74)
  await wait(350)
  const after = await frame()
  const movement = await pixelDifference(before, after)
  assert.ok(movement > 5, 'Scrubbing the camera moves the rendered scene, measured ' + movement)
  await flyTo(page, 'approach', 0.4)
  await wait(500)
  const reversed = await pixelDifference(before, await frame())
  assert.ok(reversed < movement * 0.65, 'Scrolling back retraces the camera path, measured ' + reversed)
  await flyTo(page, 'approach', 0.99)
  assert.ok(await page.locator('.film-arrival[aria-hidden="false"] h3').isVisible())
  assert.equal(await page.locator('.film-arrival a, .film-arrival button, .film-arrival dialog').count(), 0)
  await shot('flight-exit')
  await verifyArchitecture(page)

  for (const size of [
    { width: 1920, height: 720 },
    { width: 1366, height: 720 },
    { width: 1280, height: 650 },
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 320, height: 640 },
    { width: 667, height: 375 },
  ]) {
    await page.setViewportSize(size)
    await scrub('#opening', 0)
    await page.locator('#opening [data-renderer="webgl"]').waitFor()
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true, 'No overflow at ' + size.width)
    assert.equal(await page.locator('#opening .film-viewport').evaluate((el) => getComputedStyle(el).position), 'sticky')
    await wait(350)
    const headingClear = await page.locator('.film-heading').evaluate((heading) => {
      const title = heading.getBoundingClientRect()
      const inset = getComputedStyle(document.querySelector('.film-screen')).clipPath.match(/^inset\(([\d.]+)px/)
      const controls = ['.exp-wordmark', '.exp-nav-actions'].map((selector) => document.querySelector(selector).getBoundingClientRect())
      return inset && title.bottom <= Number(inset[1]) && controls.every((r) => title.right <= r.left || title.left >= r.right || title.top >= r.bottom || title.bottom <= r.top)
    })
    assert.ok(headingClear, 'Headline clears the navigation and the 3D frame at ' + size.width)
    await shot('opening-' + size.width)
    await wheelAndSettle(page, Math.round(size.height * 0.62))
    assert.ok(await page.locator('#opening').evaluate((el) => parseFloat(el.style.getPropertyValue('--meter')) > 0.2), 'Scroll works at ' + size.width + '×' + size.height)
    await verifyWorkGallery(page)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url)
  await page.locator('#opening[data-enhanced="true"]').waitFor()
  const restingScene = page.locator('#opening :is([data-renderer="canvas2d"], [data-renderer="webgl"]) canvas')
  await restingScene.waitFor({ timeout: 10000 })
  const reducedTravel = await page.locator('#opening').evaluate((el) => el.offsetHeight - innerHeight)
  assert.ok(reducedTravel >= 300, 'Deliberate scrolling can traverse the complete opening with reduced motion')
  assert.ok(await page.getByRole('link', { name: 'Skip intro' }).isVisible())
  assert.equal(await page.locator('#opening button:visible').count(), 0)
  assert.ok(await page.locator('#flight').isVisible())
  assert.ok(await page.locator('.film-reel-frame video').evaluate((el) => el.paused))
  const reducedFrame = () => page.screenshot({ clip: { x: 45, y: 290, width: 300, height: 312 } })
  const resting = await reducedFrame()
  await wait(400)
  assert.ok((await pixelDifference(resting, await reducedFrame())) < 0.6, 'Reduced-motion scene stays still on arrival')
  await wheelAndSettle(page, Math.round(reducedTravel * 0.7))
  const arrived = await reducedFrame()
  assert.ok((await pixelDifference(resting, arrived)) > 13, 'Reduced-motion scroll reaches a visibly different late pose')
  await wait(400)
  assert.ok((await pixelDifference(arrived, await reducedFrame())) < 0.6, 'Reduced-motion pose holds steady after the wheel stops')
  await page.getByRole('link', { name: 'Skip intro' }).click()
  await page.waitForFunction(() => {
    const reel = document.querySelector('#studio-reel')
    const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    return location.hash === '#studio-reel' && Math.abs(reel.getBoundingClientRect().top - inset) < 3
  })
  await verifyReelSweep(page)
  const reducedVideoTime = await page.locator('.film-reel-frame video').evaluate((clip) => clip.currentTime)
  await page.waitForFunction((t) => {
    const clip = document.querySelector('.film-reel-frame video')
    return !clip.paused && Math.abs(clip.currentTime - t) > 0.15
  }, reducedVideoTime)
  await verifyWorkGallery(page)
  await flyTo(page, 'approach', 0.57)
  await waitForFlightRenderer(page)
  await wait(500)
  const restingFlight = await reducedFrame()
  await wait(360)
  assert.ok((await pixelDifference(restingFlight, await reducedFrame())) < 0.8, 'Reduced-motion closing scene stays still when scrolling stops')
  await flyTo(page, 'approach', 0.78)
  assert.ok((await pixelDifference(restingFlight, await reducedFrame())) > 8, 'A deliberate scroll changes the closing camera pose under reduced motion')
  await verifyArchitecture(page)
  const staticContext = await browser.newContext({ javaScriptEnabled: false })
  const staticPage = await staticContext.newPage()
  await staticPage.goto(url)
  assert.ok(await staticPage.locator('#opening [data-renderer="fallback"]').isVisible())
  assert.ok(await staticPage.locator('#opening').evaluate((el) => el.offsetHeight <= innerHeight + 2))
  await verifyWorkGallery(staticPage)
  await staticContext.close()
  const fallbackContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' })
  await fallbackContext.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null
      return getContext.call(this, type, ...args)
    }
  })
  const fallbackPage = await fallbackContext.newPage()
  const fallbackErrors = []
  const rendererErrors = []
  fallbackPage.on('pageerror', (error) => fallbackErrors.push(error.message))
  fallbackPage.on('console', (message) => {
    if (message.type() === 'error' && /THREE.*WebGLRenderer|Error creating WebGL context/.test(message.text())) rendererErrors.push(message.text())
  })
  await fallbackPage.route('**/*googletagmanager.com/**', (route) => route.abort())
  await fallbackPage.goto(url)
  await fallbackPage.locator('#opening[data-webgl="unavailable"]').waitFor()
  const fallbackArt = fallbackPage.locator('#opening [data-renderer="canvas2d"] canvas')
  await fallbackArt.waitFor()
  assert.equal(await fallbackPage.locator('#opening .film-viewport').evaluate((el) => getComputedStyle(el).position), 'sticky')
  assert.ok(await fallbackPage.locator('#opening').evaluate((el) => el.offsetHeight > innerHeight + 200))
  assert.ok(await fallbackPage.locator('#flight').isVisible(), 'The closing journey keeps its projected fallback when WebGL is unavailable')
  assert.equal(await fallbackPage.locator('h1').evaluate((el) => getComputedStyle(el).opacity), '1')
  const fallbackFrame = () => fallbackPage.screenshot({ clip: { x: 25, y: 335, width: 340, height: 340 } })
  const fallbackIdle = await fallbackFrame()
  await fallbackPage.waitForTimeout(700)
  const fallbackStart = await fallbackFrame()
  assert.ok((await pixelDifference(fallbackIdle, fallbackStart)) > 2, '2D animation runs on arrival')
  await wheelAndSettle(fallbackPage, 260)
  assert.ok((await pixelDifference(fallbackStart, await fallbackFrame())) > 4, '2D opening responds to a wheel gesture')
  await wheelAndSettle(fallbackPage, -260)
  await fallbackPage.locator('#opening .film-rail a').click()
  await fallbackPage.waitForFunction(() => document.querySelector('#studio-reel').getBoundingClientRect().top < innerHeight)
  await fallbackPage.screenshot({ path: output + '/no-webgl-fallback.png' })
  await flyTo(fallbackPage, 'approach', 0.88)
  await fallbackPage.locator('#flight canvas[data-renderer="canvas2d"], #flight [data-renderer="canvas2d"] canvas').waitFor({ timeout: 15000 })
  await fallbackPage.emulateMedia({ reducedMotion: 'reduce' })
  await verifyArchitecture(fallbackPage)
  assert.deepEqual(fallbackErrors, [])
  assert.deepEqual(rendererErrors, [])
  await fallbackContext.close()
  assert.deepEqual(errors, [])
  console.log('Verified eased wheel input and reversal, autoplay on visibility, project gallery links, artwork, deep links, keyboard access and responsive layout, five scroll-driven interiors on one canvas, reduced motion and the projected 2D fallback.')
} finally {
  await browser.close()
}
