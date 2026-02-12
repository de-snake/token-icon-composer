# Token Icon Composer

A command-line tool that combines multiple token/protocol SVG icons into a single composite icon. It fetches base icons directly from the [Gearbox-protocol/static](https://github.com/Gearbox-protocol/static) repository — no need to download anything manually.

## Prerequisites

You need **Node.js v18 or later** installed on your machine.

**Check if you have it:**

```bash
node --version
```

If you see a version number (like `v18.x.x` or higher), you're good. If not, install Node.js from [nodejs.org](https://nodejs.org/) (pick the LTS version).

## Setup

1. **Download this repository.** Click the green **Code** button above, then **Download ZIP**. Unzip it somewhere on your computer (e.g., your Desktop).

   Or, if you're comfortable with git:
   ```bash
   git clone https://github.com/Gearbox-protocol/token-icon-composer.git
   ```

2. **Open a terminal** and navigate to the folder:
   ```bash
   cd ~/Desktop/token-icon-composer   # adjust to wherever you unzipped it
   ```

That's it — no `npm install` or other setup needed.

## Quick Start

Combine 2 tokens into one icon:

```bash
node compose.mjs eth dai
```

This creates `outputs/eth_dai.svg` — open it in your browser or any SVG viewer to check the result.

## Usage

```
node compose.mjs [options] <icon1> <icon2> ... [/path/to/local.svg]
```

### Icon names

Use the token or protocol name as it appears in the [static repo](https://github.com/Gearbox-protocol/static/tree/main/public/tokens). For example: `eth`, `dai`, `usdc`, `wbtc`, `aave`, etc.

The tool searches both `tokens/` and `protocols/` directories automatically.

### Options

| Flag | Description |
|---|---|
| `-n, --name NAME` | Set the output file name (default: `icon1_icon2_...iconN`) |
| `-l, --layout N` | Force a specific layout (1-5). Defaults to the number of icons |
| `-o, --output PATH` | Write to a specific file path instead of `outputs/` |
| `-h, --help` | Show help |

### Examples

**2 icons** (overlapping, first on top):
```bash
node compose.mjs eth dai
# → outputs/eth_dai.svg
```

**4 icons in a 2x2 grid:**
```bash
node compose.mjs eth dai usdc wbtc
# → outputs/eth_dai_usdc_wbtc.svg
```

**Custom output name:**
```bash
node compose.mjs --name my_pool eth dai usdc wbtc
# → outputs/my_pool.svg
```

**Using a local SVG** for an icon not in the static repo:
```bash
node compose.mjs wbtc cbbtc hemibtc ~/Desktop/cbbtc.svg
# → outputs/wbtc_cbbtc_hemibtc.svg
# The file path is matched to the "cbbtc" icon by its filename.
```

**Save to a specific location:**
```bash
node compose.mjs -o ~/Desktop/result.svg eth dai
# → ~/Desktop/result.svg
```

## Layouts

The position of each icon depends on how many you provide:

| Count | Layout |
|---|---|
| 1 | Full 24x24 canvas |
| 2 | First icon top-left, second bottom-right (overlapping) |
| 3 | Triangle: bottom-left, top-center, bottom-right |
| 4 | 2x2 grid |
| 5 | Center + four corners |

**The first icon listed is always rendered on top** (in front of the others).

To control which icon goes where, just reorder them:

```bash
# beefy in top-right (position 2):
node compose.mjs wbtc beefy cbbtc hemibtc ~/Desktop/cbbtc.svg
```

The 4-icon grid positions are:

```
 1  2
 3  4
```

## What if an icon isn't found?

If a name doesn't match anything in the static repo, the tool will:

1. **Suggest similar names** you might have meant
2. **Let you pick** one of the suggestions (type the number)
3. **Or enter a file path** to a local SVG file
4. **Or type `skip`** to abort

Example:
```
  "cbbtc" not found. Similar icons:
    1) btcb  (tokens/)
    2) ebtc  (tokens/)
    3) wbtc  (tokens/)
Pick a number, enter a file path, or "skip" to abort:
```

## Troubleshooting

**"command not found: node"** — Install Node.js from [nodejs.org](https://nodejs.org/)

**"Provide 1 to 5 icon names"** — You need at least one icon name. Check you didn't accidentally pass only file paths.

**Icon looks wrong / colors overlap** — Some icons use internal SVG IDs (like `id="a"` for gradients). When two icons use the same ID, they can interfere. Fix: open the source SVGs in a text editor, find duplicate `id="..."` values, and rename one.

**"Not a valid SVG"** — The file doesn't contain SVG markup. Make sure it's actually an `.svg` file, not a `.png` or `.jpg`.
