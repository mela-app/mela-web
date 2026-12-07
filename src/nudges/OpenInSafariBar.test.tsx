import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { safariUrl } from '../lib/appLinks'
import { OpenInSafariBar, SAFARI_TRIED_KEY } from './OpenInSafariBar'

const URL = 'x-safari-https://mela.example/live/1'

describe('OpenInSafariBar', () => {
  beforeEach(() => window.sessionStorage.clear())

  it('tries Safari by itself once, then stays with a way there', () => {
    const navigate = vi.fn()
    const { unmount } = render(<OpenInSafariBar url={URL} navigate={navigate} />)

    expect(navigate).toHaveBeenCalledWith(URL)
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', URL)
    expect(screen.getByRole('button', { name: 'copy the link' })).toBeInTheDocument()

    // Back again (a reload): no second jump.
    unmount()
    navigate.mockClear()
    render(<OpenInSafariBar url={URL} navigate={navigate} />)
    expect(navigate).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem(SAFARI_TRIED_KEY)).toBe('1')
  })
})

describe('safariUrl', () => {
  it("is this page's address for Safari", () => {
    expect(safariUrl('https://mela.example/live/1?x=1')).toBe('x-safari-https://mela.example/live/1?x=1')
    expect(safariUrl('http://localhost:5173/live/1')).toBe('x-safari-http://localhost:5173/live/1')
  })
})
