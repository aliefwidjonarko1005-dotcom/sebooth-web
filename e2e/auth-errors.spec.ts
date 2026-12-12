import { expect, test, type Page, type Route } from '@playwright/test'

// The auth server is faked, so these run without touching the real one
async function loginWith(page: Page, answer: (route: Route) => Promise<void>) {
  await page.route('**/auth/v1/token**', answer)
  await page.goto('/login')
  await page.getByLabel('Email').fill('tes@example.com')
  await page.locator('#login-password').fill('bukan-password')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }

test('login blames the server, not the connection, when the server times out', async ({ page }) => {
  await loginWith(page, (route) => route.fulfill({ status: 504, headers: cors, body: 'upstream request timeout' }))
  await expect(page.getByText('Server Sebooth sedang gangguan')).toBeVisible()
  await expect(page.getByText('Periksa koneksi internetmu')).toHaveCount(0)
})

test('login asks to check the connection when the request never arrives', async ({ page }) => {
  await loginWith(page, (route) => route.abort('internetdisconnected'))
  await expect(page.getByText('Periksa koneksi internetmu')).toBeVisible()
})
