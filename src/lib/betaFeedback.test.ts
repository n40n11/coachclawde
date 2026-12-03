import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BetaPost } from '../components/feed/BetaPost'

const GROUP = 'https://chat.whatsapp.com/ExampleInvite'

function render(href = GROUP) {
  const html = renderToStaticMarkup(createElement(BetaPost, { href }))
  const attr = (name: string) => html.match(new RegExp(`<a[^>]*\\s${name}="([^"]*)"`))?.[1]
  return { html, href: attr('href'), target: attr('target'), rel: attr('rel') }
}

describe('BetaPost', () => {
  it('shows as a pinned post from Coach Clawde', () => {
    const { html } = render()
    expect(html).toMatch(/^<article\b/)
    expect(html).toContain('Pinned')
    expect(html).toContain('Coach Clawde')
  })

  it('shows a beta notice without a link when the group link is unavailable', () => {
    const { html } = render('')
    expect(html).toContain('beta')
    expect(html).not.toContain('<a ')
  })

  it('links to the beta testers’ WhatsApp group', () => {
    const { html, href } = render()
    expect(href).toBe(GROUP)
    expect(html.match(/<a\b/g)).toHaveLength(1)
    expect(html).toContain('WhatsApp group')
  })

  it('opens in a new tab without giving WhatsApp a handle on the app', () => {
    const { target, rel } = render()
    expect(target).toBe('_blank')
    expect(rel?.split(' ')).toContain('noopener')
    expect(rel?.split(' ')).toContain('noreferrer')
  })
})
