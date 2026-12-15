# 4. Bought parts: a short BOM at three distributors

Three lines of a bill of materials searched at DigiKey, Mouser and Nexar
(Octopart). Nothing is uploaded: a search sends only the words.

## Run it

Each distributor gives API keys to its own account holders. From
`packages/fabmcp`, after `npm run build`, with the keys you have:

```sh
FABMCP_DIGIKEY_CLIENT_ID=... FABMCP_DIGIKEY_CLIENT_SECRET=... \
FABMCP_MOUSER_API_KEY=... \
FABMCP_NEXAR_CLIENT_ID=... FABMCP_NEXAR_CLIENT_SECRET=... \
node examples/04-bom-search/run.mjs
```

## Output

Captured on 2026-12-14 on a computer with **no distributor keys**, so this is
what fabmcp answers without them: which variables each distributor needs, and
no parts. It has not been run with live keys. The adapters are tested against
recorded responses from each API (`test/vendors/`).

```text

U1  search_parts  "NE555P"  (need 10)
-------------------------------------
  digikey  not-configured: Set FABMCP_DIGIKEY_CLIENT_ID, FABMCP_DIGIKEY_CLIENT_SECRET to use the DigiKey API.
  mouser   not-configured: Set FABMCP_MOUSER_API_KEY to use the Mouser API. Enable the relevant Search or Order History API in My Mouser.
  nexar    not-configured: Set FABMCP_NEXAR_CLIENT_ID, FABMCP_NEXAR_CLIENT_SECRET to use the Octopart via Nexar API.

C1  search_parts  "100nF 50V X7R 0603"  (need 100)
--------------------------------------------------
  digikey  not-configured: Set FABMCP_DIGIKEY_CLIENT_ID, FABMCP_DIGIKEY_CLIENT_SECRET to use the DigiKey API.
  mouser   not-configured: Set FABMCP_MOUSER_API_KEY to use the Mouser API. Enable the relevant Search or Order History API in My Mouser.
  nexar    not-configured: Set FABMCP_NEXAR_CLIENT_ID, FABMCP_NEXAR_CLIENT_SECRET to use the Octopart via Nexar API.

J1  search_parts  "USB-C receptacle 16 pin"  (need 10)
------------------------------------------------------
  digikey  not-configured: Set FABMCP_DIGIKEY_CLIENT_ID, FABMCP_DIGIKEY_CLIENT_SECRET to use the DigiKey API.
  mouser   not-configured: Set FABMCP_MOUSER_API_KEY to use the Mouser API. Enable the relevant Search or Order History API in My Mouser.
  nexar    not-configured: Set FABMCP_NEXAR_CLIENT_ID, FABMCP_NEXAR_CLIENT_SECRET to use the Octopart via Nexar API.
```

With a key set, each distributor's row becomes its matching parts: the part
number, stock, the price break that applies at the quantity needed, the
description and the link.
