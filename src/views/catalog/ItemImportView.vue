<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NGi,
  NGrid,
  NIcon,
  NP,
  NResult,
  NText,
  NUpload,
  NUploadDragger,
  type DataTableColumns,
  type UploadFileInfo,
} from 'naive-ui'
import { CloudUploadOutline } from '@vicons/ionicons5'
import { ApiError } from '@/api/client'
import { itemsApi } from '@/api/endpoints'
import type { ImportResult } from '@/api/types'
import PageHeader from '@/components/PageHeader.vue'
import { saveBlob } from '@/lib/download'
import { todayInColombo } from '@/lib/dates'
import { useAuthStore } from '@/stores/auth'
import { notifyError } from '@/ui/feedback'

const auth = useAuthStore()

/** Extra columns for this business's features (the API only exports and templates these). */
const featureColumns = computed(() =>
  [
    auth.hasFeature('serial_numbers') && {
      name: 'serial_numbers',
      help: 'yes/no — each unit has a serial / IMEI number',
    },
    auth.hasFeature('serial_numbers') && {
      name: 'warranty_months',
      help: 'Warranty in months, e.g. 12',
    },
    auth.hasFeature('batches') && {
      name: 'expiry_dates',
      help: 'yes/no — stock is received with expiry dates',
    },
    auth.hasFeature('modifiers') && {
      name: 'add_ons',
      help: 'Add-on group names separated by |, e.g. Spice level|Extras',
    },
  ].filter((c): c is { name: string; help: string } => !!c),
)
const canImport = computed(() => auth.can('catalog.manage'))

const files = ref<UploadFileInfo[]>([])
const importing = ref(false)
const result = ref<ImportResult | null>(null)
const generalError = ref<string | null>(null)

interface RowError {
  line: number
  column: string
  message: string
}
const rowErrors = ref<RowError[]>([])

const errorColumns: DataTableColumns<RowError> = [
  { title: 'Line', key: 'line', width: 80 },
  { title: 'Column', key: 'column', width: 140 },
  { title: 'Problem', key: 'message' },
]

async function runImport(): Promise<void> {
  const file = files.value[0]?.file
  if (!file) return

  importing.value = true
  result.value = null
  generalError.value = null
  rowErrors.value = []

  try {
    result.value = await itemsApi.importCsv(file)
    files.value = []
  } catch (e) {
    if (e instanceof ApiError && e.status === 422) {
      // Row errors arrive as "rows.{line}.{column}"; file-level ones as "file".
      for (const [field, messages] of Object.entries(e.fields)) {
        const match = /^rows\.(\d+)\.(.+)$/.exec(field)
        if (match) {
          messages.forEach((message) =>
            rowErrors.value.push({ line: Number(match[1]), column: match[2] ?? '', message }),
          )
        } else {
          generalError.value = messages.join(' ')
        }
      }
      rowErrors.value.sort((a, b) => a.line - b.line)
      generalError.value ??= rowErrors.value.length
        ? `${e.message} ${rowErrors.value.length} problem(s) found.`
        : e.message
    } else {
      notifyError(e)
    }
  } finally {
    importing.value = false
  }
}

async function download(kind: 'export' | 'template'): Promise<void> {
  try {
    const { blob, filename } =
      kind === 'export' ? await itemsApi.exportCsv() : await itemsApi.importTemplate()
    saveBlob(
      blob,
      filename ?? (kind === 'export' ? `items-${todayInColombo()}.csv` : 'items-template.csv'),
    )
  } catch (e) {
    notifyError(e)
  }
}
</script>

<template>
  <PageHeader
    title="Import / export items"
    subtitle="Move your catalog in and out with CSV files."
  />

  <NGrid cols="1 l:3" responsive="screen" :x-gap="16" :y-gap="16">
    <NGi span="1 l:2">
      <NCard title="Import from CSV">
        <template v-if="canImport">
          <NAlert type="info" style="margin-bottom: 16px">
            One row per variant; rows with the same item name become one item. Prices are in rupees
            (e.g. 1250.00). The import adds new items only and is all-or-nothing: if any row has a
            problem, nothing is imported.
          </NAlert>
          <NUpload
            v-model:file-list="files"
            :max="1"
            accept=".csv,text/csv"
            :default-upload="false"
          >
            <NUploadDragger>
              <NIcon :component="CloudUploadOutline" size="40" :depth="3" />
              <NP style="margin: 8px 0 0">Click or drag a CSV file here</NP>
              <NText depth="3" style="font-size: 12px">Up to 5,000 rows, 5 MB</NText>
            </NUploadDragger>
          </NUpload>
          <NButton
            type="primary"
            style="margin-top: 12px"
            :loading="importing"
            :disabled="!files.length"
            @click="runImport"
            >Import</NButton
          >
        </template>
        <NAlert v-else type="info"
          >Only managers and owners can import items, and not while the account is
          read-only.</NAlert
        >

        <NResult
          v-if="result"
          status="success"
          title="Import complete"
          :description="`${result.items_created} item(s) and ${result.variants_created} variant(s) added${result.categories_created ? `, plus ${result.categories_created} new categor${result.categories_created === 1 ? 'y' : 'ies'}` : ''}.`"
          style="margin-top: 16px"
        >
          <template #footer><RouterLink :to="{ name: 'items' }">View items</RouterLink></template>
        </NResult>

        <template v-if="generalError">
          <NAlert type="error" title="Nothing was imported" style="margin-top: 16px">{{
            generalError
          }}</NAlert>
          <NDataTable
            v-if="rowErrors.length"
            size="small"
            :columns="errorColumns"
            :data="rowErrors"
            :max-height="400"
            style="margin-top: 12px"
          />
        </template>
      </NCard>
    </NGi>

    <NGi>
      <NCard title="Downloads">
        <p class="muted" style="margin-top: 0">
          Start from the template, or export your catalog to edit it in a spreadsheet.
        </p>
        <div class="downloads">
          <NButton block @click="download('template')">Download template</NButton>
          <NButton block @click="download('export')">Export all items</NButton>
        </div>
        <template v-if="featureColumns.length">
          <p class="muted">Extra columns for your business (optional):</p>
          <ul class="cols" data-test="feature-columns">
            <li v-for="c in featureColumns" :key="c.name">
              <code>{{ c.name }}</code> — {{ c.help }}
            </li>
          </ul>
        </template>
      </NCard>
    </NGi>
  </NGrid>
</template>

<style scoped>
.downloads {
  display: grid;
  gap: 8px;
}
.cols {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.7;
}
</style>
