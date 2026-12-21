#!/usr/bin/env node
// Tiny Porkbun API helper. Reads PORKBUN_API_KEY and PORKBUN_SECRET_KEY from the
// environment and never prints them.
//
//   node tools/porkbun.mjs ping
//   node tools/porkbun.mjs domain/getNs/playbeerleaguelegends.com
//   node tools/porkbun.mjs domain/updateNs/playbeerleaguelegends.com '{"ns":["a.ns.cloudflare.com","b.ns.cloudflare.com"]}'
//   node tools/porkbun.mjs domain/getUrlForwarding/beerleaguelegends.net
//   node tools/porkbun.mjs domain/addUrlForward/beerleaguelegends.net '{"subdomain":"","location":"https://playbeerleaguelegends.com","type":"permanent","includePath":"no","wildcard":"yes"}'

const [endpoint, extra = "{}"] = process.argv.slice(2);
const apikey = process.env.PORKBUN_API_KEY;
const secretapikey = process.env.PORKBUN_SECRET_KEY;

if (!endpoint) {
  console.error("usage: node tools/porkbun.mjs <endpoint> [json-body]");
  process.exit(2);
}
if (!apikey || !secretapikey) {
  console.error("PORKBUN_API_KEY and PORKBUN_SECRET_KEY must be set in the environment.");
  process.exit(2);
}

const body = { ...JSON.parse(extra), apikey, secretapikey };
const res = await fetch(`https://api.porkbun.com/api/json/v3/${endpoint}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
const json = await res.json().catch(() => ({ status: "ERROR", message: `HTTP ${res.status}` }));
// ping echoes the caller's IP; no need to print it
delete json.yourIp;
delete json.xForwardedFor;
console.log(JSON.stringify(json, null, 2));
process.exit(json.status === "SUCCESS" ? 0 : 1);
