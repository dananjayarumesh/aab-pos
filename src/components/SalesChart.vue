<script setup lang="ts">
import { computed } from 'vue'
import { Line } from 'vue-chartjs'
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { formatMoney } from '@/lib/money'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip)

/** Daily net sales (cents) as a line chart. */
const props = defineProps<{ labels: string[]; values: number[] }>()

const data = computed(() => ({
  labels: props.labels,
  datasets: [
    {
      label: 'Net sales',
      data: props.values.map((cents) => cents / 100),
      borderColor: '#2563eb',
      backgroundColor: 'rgba(37, 99, 235, 0.12)',
      fill: true,
      tension: 0.3,
      pointRadius: 3,
    },
  ],
}))

const options = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: (ctx: { parsed: { y: number | null } }) =>
          formatMoney(Math.round((ctx.parsed.y ?? 0) * 100)),
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        callback: (value: string | number) => `Rs ${Number(value).toLocaleString('en-LK')}`,
      },
    },
    x: { grid: { display: false } },
  },
}
</script>

<template>
  <div style="height: 280px"><Line :data="data" :options="options" /></div>
</template>
