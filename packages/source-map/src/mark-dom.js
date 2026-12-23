const SVG_SPACE = 'http://www.w3.org/2000/svg';
const HTML_SPACE = 'http://www.w3.org/1999/xhtml';
const SVG_TAG = 'svg';

const spaceOf = (tag, parent) => (tag === SVG_TAG || parent.namespaceURI === SVG_SPACE ? SVG_SPACE : HTML_SPACE);

const fits = (node, wanted) => node !== undefined && (typeof wanted === 'string' ? node.nodeName === '#text' : node.localName === wanted.tag);

function make(parent, wanted) {
  const doc = parent.ownerDocument;

  return typeof wanted === 'string' ? doc.createTextNode(wanted) : doc.createElementNS(spaceOf(wanted.tag, parent), wanted.tag);
}

function dress(element, attributes) {
  for (const { name } of [...element.attributes]) {
    if (!(name in attributes)) {
      element.removeAttribute(name);
    }
  }
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'style') {
      element.style.cssText = value;
      continue;
    }
    if (element.getAttribute(name) !== value) {
      element.setAttribute(name, value);
    }
  }
}

function fill(node, wanted) {
  if (typeof wanted !== 'string') {
    dress(node, wanted.attributes);
    redraw(node, wanted.children);
    return;
  }
  if (node.data !== wanted) {
    node.data = wanted;
  }
}

export function redraw(parent, nodes) {
  nodes.forEach((wanted, i) => {
    const old = parent.childNodes[i];
    const node = fits(old, wanted) ? old : make(parent, wanted);
    if (old === undefined) {
      parent.append(node);
    } else if (old !== node) {
      old.replaceWith(node);
    }
    fill(node, wanted);
  });
  while (parent.childNodes.length > nodes.length) {
    parent.lastChild.remove();
  }
}
