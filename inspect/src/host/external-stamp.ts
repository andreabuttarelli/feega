const SOURCE_ATTR = 'data-feega-src';
const EXTERNAL_SOURCE = 'ext';

const SKIPPED = '<script\\b[\\s\\S]*?<\\/script>|<style\\b[\\s\\S]*?<\\/style>|<template\\b[\\s\\S]*?<\\/template>|<!--[\\s\\S]*?-->';
const CONTROL = '<(a|button|input|select|textarea|summary)(\\s[^>]*?)?(\\/?)>';
const TAGS = new RegExp(`${SKIPPED}|${CONTROL}`, 'gi');

const stamped = (attributes: string) => attributes.includes(SOURCE_ATTR);

export function stampControls(html: string): string {
  let count = 0;

  return html.replace(TAGS, (found: string, tag?: string, attributes = '', close = '') => {
    if (!tag || stamped(attributes)) {
      return found;
    }
    count += 1;

    return `<${tag}${attributes.trimEnd()} ${SOURCE_ATTR}="${EXTERNAL_SOURCE}:${count}"${close}>`;
  });
}
