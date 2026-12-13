import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './landing.css'

const video = document.querySelector<HTMLVideoElement>('.film video')
const timecode = document.querySelector<HTMLElement>('[data-timecode]')

if (video) {
  // Motion stays opt-in for people who asked their system for less of it.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    video.removeAttribute('autoplay')
    video.pause()
    video.controls = true
  }
  if (timecode) {
    const show = () => {
      const s = Math.floor(video.currentTime)
      timecode.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
    }
    video.addEventListener('timeupdate', show)
  }
}
