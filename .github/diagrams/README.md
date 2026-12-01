# README diagrams

The README pictures come from `readme-system.mmd` (the system) and `readme-refusal.mmd` (your transaction accepted, the 12 words alone refused). Edit the Mermaid source, then render light and dark PNGs into `.github/assets/` at 2× with Mermaid CLI. The theme files use Kannuki's colours: lime `#b9f302` on near-black in dark, deep green `#457a39` on white in light. The banner and demo cover are SVG sources in `.github/assets/`, rendered with `rsvg-convert -w 2560 -h 1280`.

```sh
mmdc -i .github/diagrams/readme-system.mmd -o .github/assets/system-light.png -c .github/diagrams/mermaid-light.json -b '#ffffff' -s 2
mmdc -i .github/diagrams/readme-system.mmd -o .github/assets/system-dark.png -c .github/diagrams/mermaid-dark.json -b '#000000' -s 2
mmdc -i .github/diagrams/readme-refusal.mmd -o .github/assets/refusal-light.png -c .github/diagrams/mermaid-light.json -b '#ffffff' -s 2
mmdc -i .github/diagrams/readme-refusal.mmd -o .github/assets/refusal-dark.png -c .github/diagrams/mermaid-dark.json -b '#000000' -s 2
```

Mermaid CLI needs a local Chromium. Where Puppeteer cannot find one, pass `-p` with a Puppeteer config whose `executablePath` is your Chrome.
