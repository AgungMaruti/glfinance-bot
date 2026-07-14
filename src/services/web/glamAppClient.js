const GLAM_APP_URL = process.env.GLAM_APP_URL || 'https://glamapp-psi.vercel.app'
const BOT_TOKEN = process.env.BOT_SECRET_TOKEN

export async function fetchWebAppData() {
  try {
    const response = await fetch(`${GLAM_APP_URL}/api/bot/data`, {
      headers: {
        'x-bot-token': BOT_TOKEN,
        'Content-Type': 'application/json'
      }
    })

    if (!response.ok) {
      console.error('[WebApp] API error:', response.status)
      return null
    }

    const result = await response.json()
    return result.data
  } catch (err) {
    console.error('[WebApp] Fetch error:', err.message)
    return null
  }
}
