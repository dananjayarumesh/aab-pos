<script setup lang="ts">
import { computed } from 'vue'
import type { LabelElement } from '@/api/types'

/**
 * To-scale preview of a label template, drawn in millimetres. Sample data stands in for
 * item fields; the PDF from the API is what prints.
 */
const props = defineProps<{ width: number; height: number; elements: LabelElement[] }>()

const SAMPLE: Record<string, string> = {
  item_name: 'Basmati Rice',
  variant_name: '5 kg',
  sku: 'SKU12345678',
  price: 'Rs. 2,250.00',
  store_name: 'Main store',
}

const PT_TO_MM = 25.4 / 72

const shapes = computed(() =>
  props.elements.map((el) => {
    const size = (el.font_size ?? 8) * PT_TO_MM
    const width = el.width_mm ?? props.width - el.x_mm
    const anchor = el.align === 'C' ? 'middle' : el.align === 'R' ? 'end' : 'start'
    const x = el.align === 'C' ? el.x_mm + width / 2 : el.align === 'R' ? el.x_mm + width : el.x_mm

    return {
      el,
      text: el.type === 'text' ? (el.text ?? '') : (SAMPLE[el.type] ?? ''),
      size,
      x,
      anchor,
      // Barcode stand-in: alternating bars across the box.
      bars:
        el.type === 'barcode'
          ? Array.from({ length: 28 }, (_, i) => ({
              x: el.x_mm + (i * (el.width_mm ?? 20)) / 28,
              w: ((i % 3) + 1) * ((el.width_mm ?? 20) / 28 / 3),
            }))
          : [],
    }
  }),
)
</script>

<template>
  <svg
    class="label-preview"
    :viewBox="`0 0 ${width} ${height}`"
    :style="{ aspectRatio: `${width} / ${height}` }"
    role="img"
    :aria-label="`Label preview, ${width} by ${height} mm`"
  >
    <rect
      x="0"
      y="0"
      :width="width"
      :height="height"
      fill="#fff"
      stroke="#9ca3af"
      stroke-width="0.3"
      rx="1"
    />
    <template v-for="(shape, i) in shapes" :key="i">
      <g v-if="shape.el.type === 'barcode'">
        <rect
          v-for="(bar, j) in shape.bars"
          :key="j"
          :x="bar.x"
          :y="shape.el.y_mm"
          :width="bar.w"
          :height="(shape.el.height_mm ?? 10) * (shape.el.show_text === false ? 1 : 0.8)"
          fill="#111"
        />
        <text
          v-if="shape.el.show_text !== false"
          :x="shape.el.x_mm + (shape.el.width_mm ?? 20) / 2"
          :y="shape.el.y_mm + (shape.el.height_mm ?? 10)"
          font-size="2"
          text-anchor="middle"
          fill="#111"
        >
          4796000000015
        </text>
      </g>
      <text
        v-else
        :x="shape.x"
        :y="shape.el.y_mm + shape.size"
        :font-size="shape.size"
        :font-weight="shape.el.bold ? 700 : 400"
        :text-anchor="shape.anchor"
        font-family="Helvetica, Arial, sans-serif"
        fill="#111"
      >
        {{ shape.text }}
      </text>
    </template>
  </svg>
</template>

<style scoped>
.label-preview {
  display: block;
  width: 100%;
  max-width: 420px;
  height: auto;
  background: repeating-conic-gradient(#f3f4f6 0% 25%, #fff 0% 50%) 50% / 12px 12px;
}
</style>
