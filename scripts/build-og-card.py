"""Render scripts/og-card.html to public/og-card.jpg (1200x630), the
showpilot.space link-preview picture. Needs Playwright's Chromium.

    python3 scripts/build-og-card.py [out.jpg]
"""
import asyncio, base64, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public" / "og-card.jpg"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1200, "height": 630})
        icon = base64.b64encode((ROOT / "public" / "icon-512.png").read_bytes()).decode()
        await pg.add_init_script(f"window.ICON_SRC = 'data:image/png;base64,{icon}';")
        await pg.goto((ROOT / "scripts" / "og-card.html").as_uri())
        await pg.wait_for_selector("body[data-ready='1']", state="attached")
        await pg.wait_for_timeout(300)
        await pg.locator("#card").screenshot(path=str(OUT), type="jpeg", quality=90)
        await b.close()
    print("wrote", OUT)

asyncio.run(main())
