import { expect, test } from '@playwright/test'

test('ESP32-S3 preview rotates with Space and persists the 44-pin model', async ({ page }) => {
  await page.goto('')
  await page.waitForLoadState('networkidle')
  await page.getByTestId('part-menu-sensors').click()
  await page.getByTestId('part-sensor-esp32-s3').click()
  await expect(page.getByLabel('放置选项').getByText('放置时按空格旋转 180°')).toBeVisible()
  const canvas = page.locator('.canvas-shell canvas').first()
  const box = (await canvas.boundingBox())!
  const [x, y, scale] = (await page.getByTestId('breadboard-canvas').getAttribute('data-board-transform'))!.split(',').map(Number)
  const anchor = { x: box.x + x! + 216 * scale!, y: box.y + y! + 249 * scale! }
  await page.mouse.move(anchor.x, anchor.y)
  await page.keyboard.press('Space')
  await page.mouse.click(anchor.x, anchor.y)
  const inspector = page.getByLabel('属性与测量')
  await expect(inspector.locator('.pin-row')).toHaveCount(44)
  await expect(inspector.locator('.meter-grid')).toHaveCount(0)
  await expect(inspector.locator('.pin-row').first()).toContainText('B2-32')
  await inspector.getByRole('button', { name: '旋转 180°' }).click()
  await expect(inspector.locator('.pin-row').first()).toContainText('C5-11')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('cycore_breadboard_workspace_v1') || '{}').document?.components[0]?.rotation === 0)
  await page.reload()
  await page.waitForLoadState('networkidle')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cycore_breadboard_workspace_v1')!).document.components[0])
  expect(saved.kind).toBe('esp32-s3')
  expect(saved.pins).toHaveLength(44)
  expect(saved.rotation).toBe(0)
})

for (const kind of ['cd4017', 'cd4026']) {
  test(`${kind} rotates its preview and placed pin map`, async ({ page }) => {
    await page.goto('')
    await page.getByTestId('part-menu-chip').click()
    await page.getByTestId(`part-chip-${kind}`).click()
    const canvas = page.locator('.canvas-shell canvas').first()
    const box = (await canvas.boundingBox())!
    const [x, y, scale] = (await page.getByTestId('breadboard-canvas').getAttribute('data-board-transform'))!.split(',').map(Number)
    const anchor = { x: box.x + x! + 216 * scale!, y: box.y + y! + 249 * scale! }
    await page.mouse.move(anchor.x, anchor.y)
    await page.keyboard.press('Space')
    await page.mouse.click(anchor.x, anchor.y)
    const inspector = page.getByLabel('属性与测量')
    await expect(inspector.locator('.pin-row')).toHaveCount(16)
    await expect(inspector.locator('.pin-row').first()).toContainText('A4-18')
    await inspector.getByRole('button', { name: '旋转 180°' }).click()
    await expect(inspector.locator('.pin-row').first()).toContainText('B2-11')
  })
}

test('holds the last ESP32-S3 preview over blocked holes without placing or selecting anything', async ({ page }) => {
  await page.goto('')
  await page.waitForLoadState('networkidle')
  const board = page.getByTestId('breadboard-canvas')
  const box = (await board.boundingBox())!
  const [x, y, scale] = (await board.getAttribute('data-board-transform'))!.split(',').map(Number)
  const screenX = (column: number) => box.x + x! + (36 + column * 18) * scale!
  const rowY = box.y + y! + 249 * scale!
  // Compare the rendered board region, excluding the pointer coordinates and floating controls.
  const snapshot = async () => {
    // Konva batches the canvas draw until the next frame.
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    return page.screenshot({ clip: { x: screenX(0), y: rowY - 25 * scale!, width: 1116 * scale!, height: 235 * scale! } })
  }
  const move = async (column: number, blocked: boolean) => {
    await page.mouse.move(screenX(column), rowY)
    await expect(board).toHaveAttribute('data-placement-blocked', String(blocked))
  }
  await page.getByTestId('part-menu-sensors').click()
  const esp = page.getByTestId('part-sensor-esp32-s3')
  await esp.click()
  await move(60, true)
  const empty = await snapshot()
  await move(10, false)
  const first = await snapshot()
  expect(first.equals(empty)).toBe(false)
  await move(60, true)
  await page.mouse.click(screenX(60), rowY)
  await expect(board).toHaveAttribute('data-selected-count', '0')
  expect((await snapshot()).equals(first)).toBe(true)
  await page.keyboard.press('Space')
  expect((await snapshot()).equals(first)).toBe(false)
  await page.keyboard.press('Escape')
  await esp.click()
  await move(60, true)
  expect((await snapshot()).equals(empty)).toBe(true)

  await move(10, false)
  await page.mouse.click(screenX(10), rowY)
  await expect(page.getByLabel('属性与测量').locator('.pin-row')).toHaveCount(44)
  await esp.click()
  await move(38, false)
  const next = await snapshot()
  await move(10, true)
  await page.mouse.click(screenX(10), rowY)
  await expect(board).toHaveAttribute('data-selected-count', '0')
  expect((await snapshot()).equals(next)).toBe(true)
  await move(34, false)
  expect((await snapshot()).equals(next)).toBe(false)
})
