'use client'

import { MotionConfig } from 'motion/react'
import { usePathname } from 'next/navigation'
import React from 'react'
import ExperienceFooter from '../experience/ExperienceFooter'
import ExperienceNav from '../experience/ExperienceNav'
import InnerPageMotion from '../experience/InnerPageMotion'
import Footer from '../footer/Footer'

const AppProvidersWrapper = ({ children }: { children: React.ReactNode }) => {
  const isExperience = usePathname() === '/'
  return (
    // reducedMotion="user" drops every transform and layout animation site-wide when the
    // visitor asks the OS for less motion, leaving only the fades.
    <MotionConfig reducedMotion="user">
      <InnerPageMotion>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <ExperienceNav />
        <main id="main-content">{children}</main>
        {isExperience ? <ExperienceFooter /> : <Footer />}
      </InnerPageMotion>
    </MotionConfig>
  )
}

export default AppProvidersWrapper
