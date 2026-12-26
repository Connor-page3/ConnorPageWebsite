"""Run from the repo root with Playwright. Options: --browser chromium, --axe /path/to/axe.min.js.

Requires Playwright >=1.48 and its selected browser binaries already installed.
Only pass trusted local axe-core code. No packages or browser assets are downloaded.
"""
import argparse
import mimetypes
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PREFIX = "/ConnorPageWebsite/"
ART = "Other/BrowserArt-main/index.html"
PAGES = ("index.html", "exp.html", "Security_Plus.html", ART, "404.html")
ASSETS = {".css", ".js", ".woff2", ".woff", ".ttf", ".svg", ".webp", ".png", ".jpg", ".jpeg", ".ico"}


class Site(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        name = path.removeprefix(PREFIX)
        if name.endswith("/") or not name:
            name += "index.html"
        file = ROOT / name
        public = name in PAGES or (file.suffix in ASSETS and name.startswith(
            ("assets/", "images/", "Other/BrowserArt-main/", "favicon.")))
        if (not path.startswith(PREFIX) or not public or any(part.startswith(".") for part in Path(name).parts)
                or file.resolve() != file or not file.is_file()):
            return self.send_error(404)
        data = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


@contextmanager
def local_site():
    with ThreadingHTTPServer(("127.0.0.1", 0), Site) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()


def check_width(page):
    extra = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    if extra > 1:
        raise AssertionError(f"horizontal overflow: {extra}px")


def check_home(page, resources):
    expect(page.locator("#cta p:has(.credential-link)")).to_have_text(
        "Explore my experience or get in touch to talk systems, security, data, or a new project.")
    links = page.locator("#cta .credential-link")
    expect(links).to_have_text(["systems", "security", "data"])
    for link, path in zip(links.all(), ("exp.html", "Security_Plus.html", "Other/BrowserArt-main/")):
        expect(link).to_have_attribute("href", path)

    # The normal suite starts with reduced motion. Test the first visit too.
    expect(page.locator("#banner h1")).to_have_css("animation-name", "none")
    page.emulate_media(reduced_motion="no-preference")
    page.reload()
    names = page.evaluate("document.getAnimations().map(a => a.animationName)")
    if names.count("hero-line") != 2 or not {"hero-name", "hero-reveal", "hero-explore"}.issubset(names):
        raise AssertionError("missing hero intro animation")
    page.evaluate("document.getAnimations().forEach(a => a.finish())")
    expect(page.locator("#banner h1")).to_have_css("opacity", "1")
    expect(page.locator("#banner .explore")).to_have_css("opacity", "1")
    page.locator("#banner .explore").click()
    expect(page.locator(".masthead .brand")).to_have_css("opacity", "1")
    landing = page.locator("#one").evaluate(
        "el => el.getBoundingClientRect().top - document.querySelector('.masthead').offsetHeight")
    if abs(landing) > 1:
        raise AssertionError("Explore did not land below the masthead")
    page.emulate_media(reduced_motion="reduce")
    page.locator(".masthead .brand").click()
    expect(page.locator("#name")).to_be_in_viewport()
    page.evaluate("history.replaceState(null, '', location.pathname)")
    page.reload()

    if not page.evaluate("""async () => {
        const faces = await document.fonts.load('400 16px "Open Sans"', 'Portfolio');
        return faces.length > 0 && faces.every(f => f.status === 'loaded');
    }""") or not any("open-sans" in path and path.endswith(".woff2") for path in resources):
        raise AssertionError("local Open Sans did not load")

    toggle = page.locator('button[aria-controls="navigation"]')
    # macOS WebKit uses Option+Tab to include links in keyboard navigation.
    page.keyboard.press("Alt+Tab" if page.context.browser.browser_type.name == "webkit" else "Tab")
    expect(page.locator(".skip")).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    banner = "banner-small.webp" if page.viewport_size["width"] <= 768 else "banner.webp"
    banners = {path for path in resources if path.startswith(PREFIX + "images/banner")}
    if banners != {PREFIX + "images/" + banner}:
        raise AssertionError("expected only the matching responsive banner")
    contact = page.locator('nav#navigation a[href="#cta"]')
    expect(toggle).to_have_attribute("aria-expanded", "false")
    toggle.click()
    expect(toggle).to_have_attribute("aria-expanded", "true")
    expect(contact).to_be_visible()
    drawer = page.get_by_role("dialog", name="Site menu")
    expect(drawer).to_be_visible()
    box = drawer.bounding_box()
    if not box or box["x"] <= 0 or abs(box["height"] - page.viewport_size["height"]) > 1:
        raise AssertionError("expected a full-height side drawer with visible backdrop")
    page.mouse.click(10, 100)
    expect(drawer).to_be_hidden()
    expect(toggle).to_be_focused()
    toggle.click()
    check_width(page)
    contact.focus()
    page.keyboard.press("Escape")
    expect(contact).to_be_hidden()
    expect(toggle).to_be_focused()
    toggle.click()
    contact.click()
    expect(toggle).to_have_attribute("aria-expanded", "false")
    expect(page.locator("#cta")).to_be_in_viewport()
    expect(page.locator("#cta")).to_be_focused()

    photos = set()
    for img in page.locator("img").all():
        img.scroll_into_view_if_needed()
        # WebKit can switch responsive sources when the lazy image enters view.
        expect(img).to_have_js_property("complete", True)
        img.evaluate("async img => { await img.decode(); }")
        src = urlsplit(img.evaluate("img => img.currentSrc")).path
        if src.endswith(".webp") and src in resources and img.is_visible():
            photos.add(src)
    if len(photos) < 2:
        raise AssertionError("expected two distinct local WebP photos")


def check_art(page):
    control, label = page.locator("#time-control"), page.locator("#time-label")
    expect(page.locator("#scene")).to_be_visible()
    expect(page.locator("#scene")).to_have_css("touch-action", "pan-y pinch-zoom")
    motion = page.locator("#motion-toggle")
    expect(motion).to_have_text("Play animation")
    expect(page.locator(".aircraft-light-strobe")).to_have_css("animation-play-state", "paused")
    motion.click()
    expect(motion).to_have_text("Pause animation")
    motion.click()
    expect(page.locator(".aircraft-flight")).to_have_css("animation-play-state", "paused")
    # A deliberate drag should work even when passive hover and motion are disabled.
    scene = page.locator("#scene")
    scene.hover(position={"x": 20, "y": 120})
    page.mouse.down()
    bounds = scene.bounding_box()
    page.mouse.move(bounds["x"] + bounds["width"] / 2, bounds["y"] + 130, steps=4)
    expect(scene).to_have_css("--sun-x", "50.00%")
    page.mouse.up()
    for key, text in (("End", "Night"), ("Home", "Morning light")):
        control.press(key)
        expect(label).to_have_text(text)


def check_axe(page, source):
    # Inject through the test runner, without bypassing the site's CSP or adding a script tag.
    page.evaluate("() => {\n" + source + "\n}")
    return page.evaluate("""async () => {
        const result = await window.axe.run(document, {
            runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']}
        });
        return result.violations.map(v => 'axe: ' + v.id + ' (' + v.nodes.length +
            ' nodes, first: ' + v.nodes[0].target.join(' ') + ')');
    }""")


def check_page(context, origin, name, axe):
    errors, resources = [], set()

    def local_only(route):
        if route.request.url.startswith(origin + "/"):
            return route.continue_()
        errors.append("blocked external request")
        route.abort()

    def response(r):
        if r.status >= 400:
            errors.append(f"HTTP {r.status}")
        elif r.ok:
            resources.add(urlsplit(r.url).path)

    context.route("**/*", local_only)
    context.route_web_socket("**/*", lambda ws: (errors.append("unexpected WebSocket"), ws.close()))
    page = context.new_page()
    page.set_default_timeout(7000)
    page.on("response", response)
    page.on("pageerror", lambda _: errors.append("JS exception"))
    page.on("requestfailed", lambda _: errors.append("request failed"))
    page.on("console", lambda msg: errors.append("console error") if msg.type == "error" else None)
    page.add_init_script("document.addEventListener('securitypolicyviolation', () => console.error('CSP'))")
    try:
        page.goto(origin + PREFIX + name, wait_until="networkidle")
        page.evaluate("async () => { await document.fonts.ready; }")
        check_width(page)
        if name == "index.html":
            check_home(page, resources)
        elif name == ART:
            check_art(page)
        check_width(page)
        if axe:
            errors.extend(check_axe(page, axe))
    except Exception as exc:
        errors.append(type(exc).__name__ + ": " + str(exc).split("\n")[0][:160])
    return sorted(set(errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), help="default: both")
    parser.add_argument("--axe", type=Path, help="local axe.min.js for WCAG A/AA checks")
    args = parser.parse_args()
    axe = args.axe.read_text(encoding="utf-8") if args.axe else None
    if args.axe and not axe.strip():
        parser.error("empty axe script")
    failed = False
    with local_site() as origin, sync_playwright() as pw:
        for engine in ([args.browser] if args.browser else ["chromium", "webkit"]):
            with getattr(pw, engine).launch() as browser:
                for mobile, width, height in ((False, 1440, 900), (True, 390, 844)):
                    for name in PAGES:
                        with browser.new_context(viewport={"width": width, "height": height}, is_mobile=mobile,
                                                 has_touch=mobile, reduced_motion="reduce", service_workers="block") as ctx:
                            errors = check_page(ctx, origin, name, axe)
                        print(engine, f"{width}x{height}", name, "FAIL: " + "; ".join(errors) if errors else "PASS",
                              flush=True)
                        failed |= bool(errors)
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
