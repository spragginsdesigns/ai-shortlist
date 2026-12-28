import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPublicAddress, parseDomain, readableText } from '../lib/site.ts';

test('domains are cleaned up', () => {
  assert.equal(parseDomain('https://www.Example-Site.com/path?q=1'), 'example-site.com');
  assert.equal(parseDomain('spragginsdesigns.xyz'), 'spragginsdesigns.xyz');
});

test('addresses that are not public websites are refused', () => {
  for (const bad of ['', 'localhost', '127.0.0.1', 'http://[::1]/', '2130706433', '0x7f.1', 'foo.internal', 'a b.com', 'file:///etc/passwd', 'x.local']) {
    assert.equal(parseDomain(bad), null, bad);
  }
});

test('private and reserved IPs are refused', () => {
  for (const ip of ['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:a00:1::']) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ['8.8.8.8', '76.76.21.21', '2606:4700::1111']) assert.equal(isPublicAddress(ip), true, ip);
});

test('page text keeps the title and description and drops scripts', () => {
  const text = readableText(`<head><title>Acme &amp; Co</title><meta name="description" content="Bob's invoices"><style>x{}</style></head><body><script>bad()</script><h1>Hi</h1></body>`);
  assert.equal(text, "Acme & Co\nBob's invoices\nHi");
});
