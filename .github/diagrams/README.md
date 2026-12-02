# README diagrams

The README pictures come from `readme-system.mmd` (the system) and `readme-refusal.mmd` (your transaction accepted, the 12 words alone refused). Edit the Mermaid source, then render light and dark PNGs into `.github/assets/` at 2× with Mermaid CLI. The theme files use Kannuki's colours: ink on white with blue lines in light, white on grey with soft-blue lines in dark. The banner (2560×1280, light and dark) and the 16:9 cover are captures of the live landing page's hero.

```sh
mmdc -i .github/diagrams/readme-system.mmd -o .github/assets/system-light.png -c .github/diagrams/mermaid-light.json -b '#ffffff' -s 2
mmdc -i .github/diagrams/readme-system.mmd -o .github/assets/system-dark.png -c .github/diagrams/mermaid-dark.json -b '#111114' -s 2
mmdc -i .github/diagrams/readme-refusal.mmd -o .github/assets/refusal-light.png -c .github/diagrams/mermaid-light.json -b '#ffffff' -s 2
mmdc -i .github/diagrams/readme-refusal.mmd -o .github/assets/refusal-dark.png -c .github/diagrams/mermaid-dark.json -b '#111114' -s 2
```

Mermaid CLI needs a local Chromium. Where Puppeteer cannot find one, pass `-p` with a Puppeteer config whose `executablePath` is your Chrome.
