import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BetaBanner } from '../components/layout/BetaBanner'

const GROUP = 'https://chat.whatsapp.com/ExampleInvite'

function render() {
  const html = renderToStaticMarkup(createElement(BetaBanner, { href: GROUP }))
  const attr = (name: string) => html.match(new RegExp(`<a[^>]*\\s${name}="([^"]*)"`))?.[1]
  return { html, href: attr('href'), target: attr('target'), rel: attr('rel') }
}

describe('BetaBanner', () => {
  it('links the whole banner to the beta testers’ WhatsApp group', () => {
    const { html, href } = render()
    expect(href).toBe(GROUP)
    expect(html.match(/<a\b/g)).toHaveLength(1)
    expect(html).toMatch(/^<a\b[\s\S]*<\/a>$/)
    expect(html).toContain('WhatsApp group')
    expect(html).toContain('beta-banner')
  })

  it('opens in a new tab without giving WhatsApp a handle on the app', () => {
    const { target, rel } = render()
    expect(target).toBe('_blank')
    expect(rel?.split(' ')).toContain('noopener')
    expect(rel?.split(' ')).toContain('noreferrer')
  })
})
