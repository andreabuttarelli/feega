import re
import sys

SCRIPT = """<script>
addEventListener('message', (event) => {
  if (event.data?.probe !== 'block') { return; }
  const end = performance.now() + event.data.ms;
  while (performance.now() < end) {}
  top.postMessage({ probe: 'blocked' }, '*');
});
addEventListener('load', () => top.postMessage({ probe: 'ready' }, '*'));
</script></body>"""

path = sys.argv[1]
html = open(path).read()
html = re.sub(r'<script src="https://oh\.feega\.app[^>]*></script>', '', html)
open(path, 'w').write(html.replace('</body>', SCRIPT))
