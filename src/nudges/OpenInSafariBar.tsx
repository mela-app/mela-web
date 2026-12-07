import { useEffect, useState } from 'react'

// Tried once per tab: a reload doesn't send them off again.
export const SAFARI_TRIED_KEY = 'mela.web.safariTried'

interface OpenInSafariBarProps {
  /** This page as a Safari link (`safariUrl`). */
  url: string
  /** Follows a link - the page's own location; replaceable in tests. */
  navigate?: (url: string) => void
}

/**
 * On an iPhone, inside another app's browser (TikTok, Instagram...): Google
 * sign-in is refused there and links misbehave, so the page tries once, by
 * itself, to move to Safari. Where the app doesn't let it, this stays on top:
 * Open in Safari, the app's own way there, and Copy link.
 */
export function OpenInSafariBar({ url, navigate = followLink }: OpenInSafariBarProps) {
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    let tried = false
    try {
      tried = window.sessionStorage.getItem(SAFARI_TRIED_KEY) !== null
      window.sessionStorage.setItem(SAFARI_TRIED_KEY, '1')
    } catch {
      // Storage refused: try this once anyway.
    }
    if (!tried) navigate(url)
  }, [url, navigate])

  const copy = async () => {
    const link = window.location.href
    try {
      await navigator.clipboard.writeText(link)
      setCopied('Link copied - paste it in Safari.')
    } catch {
      setCopied(link)
    }
  }

  return (
    <div className="safari-bar" role="region" aria-label="Open in Safari">
      <div className="safari-bar-row">
        <div className="safari-bar-text">
          <strong>Open in Safari</strong>
          <span>Log in, sign up and chat work best there.</span>
        </div>
        <a className="btn btn-small btn-primary" href={url}>
          Open
        </a>
      </div>
      <p className="safari-bar-help">
        Didn&apos;t open? Tap <strong>•••</strong> or the share button, then <strong>Open in Safari</strong> - or{' '}
        <button type="button" className="link-btn" onClick={() => void copy()}>
          copy the link
        </button>
        .
      </p>
      {copied && (
        <p className="safari-bar-copied" role="status">
          {copied}
        </p>
      )}
    </div>
  )
}

function followLink(url: string) {
  window.location.href = url
}
