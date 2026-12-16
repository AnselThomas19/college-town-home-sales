# College-Town Home Sales

A one-page report on 35,442 home sales around 11 US university campuses, in 18 cities, from 2023 to early 2026. It answers ten business questions about prices, days on market, property taxes and seasonality, and lets you filter the data yourself.

**Live site:** https://anselthomas19.github.io/college-town-home-sales/

## What the site answers

| | Question | Answer at the default settings |
|---|---|---|
| Q1 | Which city has the highest median sale price? | Davis, CA ($889,000) |
| Q2 | Which city's mean is furthest above its median (all rows)? | Athens, GA (+32.8%), driven by one $81.5 million sale |
| Q3 | Which cities change rank by mean price once the price rule is applied? | Athens falls 2 places; Madison and State College each rise 1 |
| Q4 | Change in median price by campus area, 2024 to 2025 | Illinois up the most (+7.6%); UC Davis and UNC Chapel Hill fell |
| Q5 | Slowest and fastest campus areas by median days on market | Slowest: Georgia (27 days). Fastest: a 4-way tie at 7 days |
| Q6 | Property tax as a percent of sale price | Highest: Illinois (1.93%). Lowest: Purdue (0.63%) |
| Q7 | Lowest median price for a chosen number of bedrooms | Interactive |
| Q8 | Shortest median days on market for a chosen price range | Interactive |
| Q9 | Sales by month for a chosen city and year | Interactive |
| Q10 | Median distance to campus for a campus area, budget and minimum bedrooms | Interactive |

The site also has an **Insights** section (how blank dates change days on market, and what it was like to build this with a coding agent) and a **Data & methods** section with every rule used.

## Features

- Filters for campus area, city, year, bedrooms and price range, with key numbers that update as you filter
- A map of the 18 cities; select a city to filter to it
- A miles-to-campus range filter with a draggable slider and exact number inputs
- Garage, basement and fireplace filters with Any, Yes, No and Unknown
- Filter settings saved in the page address, plus a Copy link button
- A side-by-side comparison of any two cities or campus areas
- A results table that sorts by any column
- Light and dark modes, and a layout that works on phones, tablets and desktops

## Rules behind the numbers

- Sales from $10,000 to $5,000,000 (inclusive) are analyzed unless a question asks for all rows.
- Days on market is `contract_date` minus `list_date`, only for sales with both dates. Blanks are never treated as zero.
- Year and month come from `sale_date`. Medians are used unless a question asks for the mean.
- `listing_id` is the key; sales that share an address are never removed.

## How it was built

- **Coding agent:** Claude (Opus 5.5) in the Claude app with Claude in Chrome. The agent read the assignment and the data description sheet, checked every answer against a separate pandas calculation, built the page, tested it in a headless browser at desktop and phone sizes, and committed each round through GitHub's web editor.
- **Stack:** plain HTML, CSS and JavaScript, with PapaParse (CSV), Chart.js and chartjs-plugin-datalabels (charts), Leaflet with CARTO tiles (map), and Inter and Source Serif 4 from Google Fonts. No build step.
- **Hosting:** GitHub Pages, published by `.github/workflows/pages.yml` on every push to `main`.
- **Design rounds:** after the first working version, the design was improved in three commits (typography and palette; styled controls and focus states; tables, map theming and phone layout).

## Data

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026. See `docs/data_description_sheet.md` for the columns and known data problems.
