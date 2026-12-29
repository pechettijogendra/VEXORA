import { Nav } from '../components/Nav'
import { Hero } from '../components/Hero'
import { Marquee } from '../components/Marquee'
import { Features } from '../components/Features'
import { StudioMock } from '../components/StudioMock'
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
        <Features />
        <StudioMock />
      </main>
      <Footer />
    </>
  )
}
