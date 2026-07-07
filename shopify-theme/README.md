# Dawn Size Chart Integration

Copy these files into your Dawn theme:

- `snippets/product-size-chart.liquid`
- `assets/product-size-chart.js`
- `assets/product-size-chart.css`

In `layout/theme.liquid`, include the assets near the other theme assets:

```liquid
{{ 'product-size-chart.css' | asset_url | stylesheet_tag }}
<script src="{{ 'product-size-chart.js' | asset_url }}" defer="defer"></script>
```

Render the snippet beside or immediately above the Size variant picker in `sections/main-product.liquid` or inside Dawn's variant picker snippet:

```liquid
{% render 'product-size-chart', product: product, section: section %}
```

The snippet only displays when `custom.size_chart_data` or `custom.size_chart_file` exists, so products without size charts are unaffected.
