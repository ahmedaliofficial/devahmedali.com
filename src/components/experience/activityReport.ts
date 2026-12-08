/** Painted into the reporting room's display by both renderers. */
export function paintActivityReport(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#0c171f'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#b7dce4'
  ctx.fillRect(0, 0, w, 4)
  ctx.fillStyle = '#f4f2e8'
  ctx.font = '600 65px Arial, sans-serif'
  ctx.fillText('Activity report', 32, 82)
  ctx.fillStyle = '#a7bbc7'
  ctx.font = '500 28px Consolas, monospace'
  ctx.textAlign = 'right'
  ctx.fillText('SAMPLE DAY', w - 32, 75)
  ctx.textAlign = 'left'
  ctx.strokeStyle = '#465967'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(32, 110)
  ctx.lineTo(w - 32, 110)
  ctx.moveTo(w / 2, 142)
  ctx.lineTo(w / 2, h - 30)
  ctx.stroke()
  for (const [i, grouping] of [
    {
      name: 'BY TEAM',
      rows: [
        ['Platform', '6h'],
        ['Product', '2h'],
      ],
    },
    {
      name: 'BY PROJECT',
      rows: [
        ['Tracker', '5h'],
        ['Portal', '3h'],
      ],
    },
  ].entries()) {
    const left = 32 + i * (w / 2),
      right = (i + 1) * (w / 2) - 32
    ctx.fillStyle = '#91d9eb'
    ctx.font = '500 34px Consolas, monospace'
    ctx.fillText(grouping.name, left, 179)
    for (const [j, [name, hours]] of grouping.rows.entries()) {
      const y = 263 + j * 98
      ctx.fillStyle = '#ebeff2'
      ctx.font = '500 48px Arial, sans-serif'
      ctx.fillText(name, left, y)
      ctx.fillStyle = '#ffcb88'
      ctx.font = '600 49px Consolas, monospace'
      ctx.textAlign = 'right'
      ctx.fillText(hours, right, y)
      ctx.textAlign = 'left'
    }
  }
}
