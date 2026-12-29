# /// script
# dependencies = ["playwright==1.66.1"]
# ///
"""Pass the preview URL and a new output directory. Requires Google Chrome."""
import base64
from pathlib import Path
from statistics import median
import sys

from playwright.sync_api import sync_playwright


SETUP = """async () => {
  const v = valley;
  const main = performance.getEntriesByType('resource').find(e => e.name.endsWith('/js/main.js'));
  // main awaits boot(), including the initial weather and season, after v.loaded.
  await import(main.name);
  const {WeatherPreview, WEATHER_SCENES} = await import(new URL('debug.js', main.name));
  const {Quality} = await import(new URL('quality.js', main.name));
  new Quality(v).set(3);
  const preview = new WeatherPreview(v, {mode: 'fly', jump: view => v.stand(...view)});
  preview.start(WEATHER_SCENES.find(s => s.id === 'creeklife'));
  v.render(0);
  await Promise.all([v.sky.ready, v.planted]);
  v.post.reset = true;
  for (let i = 0; i < 24; i++) v.render(1 / 30);
  const gl = v.renderer.getContext();
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
}"""

BATCH = """async () => {
  const gl = valley.renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext || gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('GPU timer unavailable');
  const q = gl.createQuery();
  try {
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    for (let i = 0; i < 20; i++) valley.render(1 / 30);
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    gl.flush();
    const deadline = performance.now() + 10000;
    while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.isContextLost() || gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Invalid GPU timing');
      if (performance.now() > deadline) throw Error('GPU query timed out');
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Invalid GPU timing');
    return gl.getQueryParameter(q, gl.QUERY_RESULT) / 20e6;
  } finally {
    gl.deleteQuery(q);
  }
}"""


def scene(browser, url, mode):
    page = browser.new_page(viewport={'width': 960, 'height': 540})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if 'Shader Error' in msg.text else None)
    page.goto(f'{url}?still&caustics={mode}#-123,612,1.7,122,-42,fly', wait_until='domcontentloaded')
    page.wait_for_function('window.valley?.loaded', timeout=90000)
    renderer = page.evaluate(SETUP)
    if errors:
        raise RuntimeError(errors)
    if page.evaluate('valley.water.material.defines') != {
        'FOCUS': not mode.startswith('noise'), 'NEURAL': mode.startswith('neural'), 'WATER_SHADE': '&waterShade' in mode,
    }:
        raise RuntimeError(f'Wrong shader for {mode}')
    print(mode, renderer, flush=True)
    if 'swiftshader' in renderer.lower() or 'llvmpipe' in renderer.lower():
        raise RuntimeError('Software renderer')
    return page


def compare(browser, url, output):
    modes = ['noise', 'geometric', 'neural']
    pages = {mode: scene(browser, url, mode) for mode in modes}
    times = {mode: [] for mode in modes}
    for i in range(12):
        for mode in (reversed(modes) if i % 2 else modes):
            times[mode].append(pages[mode].evaluate(BATCH))
    for mode, page in pages.items():
        print(mode, median(times[mode]), 'ms/frame', times[mode])
        page.close()

    for suffix, count in [('', 120), ('&waterShade', 6)]:
        for mode in modes:
            page = scene(browser, url, mode + suffix)
            for i in range(count):
                data = page.evaluate("() => { valley.render(1/30); return valley.canvas.toDataURL().split(',')[1]; }")
                image = base64.b64decode(data)
                name = f'{suffix[1:]}{i:03}.png'
                (output / (mode + name)).write_bytes(image)
                if suffix and image != (output / ('noise' + name)).read_bytes():
                    raise RuntimeError(f'Shade mismatch: {mode} frame {i}')
            page.close()


if __name__ == '__main__':
    _, url, directory = sys.argv
    output = Path(directory)
    output.mkdir()
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel='chrome', args=['--enable-gpu', '--use-angle=metal'])
        compare(chrome, url, output)
