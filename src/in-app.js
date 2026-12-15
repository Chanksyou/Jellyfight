// The browser inside another app (Instagram, Facebook, TikTok…): it keeps its own storage and can't go full screen,
// so a progress made there isn't the one in Safari or Chrome. Read from the user agent; null in a normal browser.
const APPS = [[/Instagram/i, 'Instagram'], [/FBAN|FBAV|FB_IAB/i, 'Facebook'], [/TikTok|musical_ly|BytedanceWebview/i, 'TikTok'], [/Snapchat/i, 'Snapchat'], [/LinkedInApp/i, 'LinkedIn'], [/\bLine\//i, 'Line']];

export function inAppBrowser(ua = navigator.userAgent) {
  return APPS.find(([re]) => re.test(ua))?.[1] ?? null;
}

// Android can hand a link to Chrome; iPhone has no reliable way out, so the player is asked.
export function chromeLink(ua = navigator.userAgent, loc = location) {
  return /Android/i.test(ua) ? `intent://${loc.host}${loc.pathname}${loc.search}#Intent;scheme=${loc.protocol.slice(0, -1)};package=com.android.chrome;end` : null;
}
