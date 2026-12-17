import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context

expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser = await p.chromium.launch(headless=True)
  context = await signed_in_context(browser, viewport={"width":1280,"height":1800})
  page = await context.new_page()
  page.on('pageerror', lambda e: print('PAGEERROR:', e))
  created_id = None
  api = None
  original = None
  verse_id = None
  try:
   await page.goto('http://localhost:8080/bible/john', wait_until='domcontentloaded')
   await expect(page.get_by_role('heading', name='John', exact=True)).to_be_visible()
   async with page.expect_response(lambda r: '/rest/v1/bible_verses?' in r.url) as chapter_response:
    await page.get_by_role('link', name='3', exact=True).click()
   response = await chapter_response.value
   verses = await response.json()
   verse_id = next(v['id'] for v in verses if v['verse'] == 16)
   headers = {k:v for k,v in response.request.headers.items() if k in ('authorization','apikey')}
   api = response.url.split('/rest/v1/')[0] + '/rest/v1/'
   original_response = await context.request.get(api + 'verse_highlights?verse_id=eq.' + verse_id + '&select=color', headers=headers)
   assert original_response.ok
   original_rows = await original_response.json()
   original = original_rows[0]['color'] if original_rows else None
   await expect(page).to_have_url('http://localhost:8080/bible/john/3')
   await expect(page.get_by_role('heading', name='John 3', exact=True)).to_be_visible()
   verse = page.get_by_role('button', name='John 3:16', exact=True)
   await expect(verse).to_contain_text('For God so loved the world')
   await verse.click()
   await expect(page.get_by_role('button', name='Save to journal', exact=True)).to_be_visible()
   color = 'Rose' if original == 'amber' else 'Amber'
   await page.get_by_role('button', name=color, exact=True).click()
   await expect(page.get_by_role('button', name='Clear', exact=True)).to_be_visible()
   await page.reload(wait_until='domcontentloaded')
   await expect(page.get_by_role('heading', name='John 3', exact=True)).to_be_visible()
   await page.get_by_role('button', name='John 3:16', exact=True).click()
   await expect(page.get_by_role('button', name='Clear', exact=True)).to_be_visible()
   print('PASS: chapter tap mounts verse text and highlighting persists after reload')
   async with page.expect_response(lambda r: r.request.method == 'POST' and '_serverFn' in r.url) as save_response:
    await page.get_by_role('button', name='Save to journal', exact=True).click()
   saved = await save_response.value
   body = await saved.text()
   ids = re.findall(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', body)
   assert len(set(ids)) == 1, 'Save must return the new entry ID'
   created_id = ids[0]
   await expect(page.get_by_text('Saved to your journal.', exact=True)).to_be_visible()
   entry_response = await context.request.get(api + 'journal_entries?id=eq.'+created_id+'&select=kind,reference,verse_text,body', headers=headers)
   entries = await entry_response.json()
   assert len(entries) == 1 and entries[0]['kind'] == 'saved_verse' and entries[0]['reference'] == 'John 3:16' and entries[0]['body'] is None
   print('PASS: saving creates a journal verse with its reference, not a reflection')
   await page.screenshot(path='/tmp/browser/bible-regression/reader.png')
   await page.get_by_role('link', name='Next', exact=True).first.click()
   await expect(page.get_by_role('heading', name='John 4', exact=True)).to_be_visible()
   await expect(page.get_by_role('button', name='John 4:1', exact=True)).to_be_visible()
   await expect(page.get_by_role('button', name='Save to journal', exact=True)).to_have_count(0)
   print('PASS: next chapter mounts fresh text and resets verse controls')
   await page.goto('http://localhost:8080/bible/psalms/34', wait_until='domcontentloaded')
   await expect(page.get_by_role('button', name='Psalms 34:18', exact=True)).to_be_visible()
   print('PASS: direct chapter link opens its text')
  except Exception:
   print('FAILED URL:', page.url)
   print(await page.locator('body').aria_snapshot())
   await page.screenshot(path='/tmp/browser/bible-regression/failure.png')
   raise
  finally:
   if api and verse_id:
    if original:
     restored = await context.request.patch(api+'verse_highlights?verse_id=eq.'+verse_id, headers=headers, data={'color':original})
    else:
     restored = await context.request.delete(api+'verse_highlights?verse_id=eq.'+verse_id, headers=headers)
    assert restored.ok, 'Restore test highlight'
   if created_id:
    cleaned = await context.request.delete(api+'journal_entries?id=eq.'+created_id, headers=headers)
    assert cleaned.ok, 'Delete only the entry returned by this test save'
   await browser.close()
asyncio.run(main())
