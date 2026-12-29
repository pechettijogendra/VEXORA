import { Nav } from '../components/Nav'
import { Hero } from '../components/Hero'
import { Marquee } from '../components/Marquee'
import { Showcase } from '../components/Showcase'
import { Features } from '../components/Features'
import { HowItWorks } from '../components/HowItWorks'
import { StudioMock } from '../components/StudioMock'
import { FinalCta } from '../components/FinalCta'
import { Footer } from '../components/Footer'
import { useLenis } from '../hooks/useLenis'

export function Landing() {
  useLenis()

  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Marquee />
        <Showcase />
        <Features />
        <HowItWorks />
        <StudioMock />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
