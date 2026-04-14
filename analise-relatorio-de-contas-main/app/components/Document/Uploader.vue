<script setup lang="ts">
const emit = defineEmits<{
  uploaded: [documents: Array<{ id: string, fileName: string, fileType: string }>]
}>()

const { t } = useI18n()
const isUploading = ref(false)
const isDragOver = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const uploadedDoc = ref<{ id: string, fileName: string, fileType: string } | null>(null)

const acceptedTypes = '.pdf,.jpg,.jpeg,.png,.webp,.csv,.xlsx'

function onDragOver(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = true
}

function onDragLeave() {
  isDragOver.value = false
}

async function onDrop(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = false
  const files = e.dataTransfer?.files
  if (files && files.length > 0) {
    await uploadFiles(files)
  }
}

function onFileSelect(e: Event) {
  const target = e.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    uploadFiles(target.files)
  }
}

function openFilePicker() {
  fileInput.value?.click()
}

async function uploadFiles(files: FileList) {
  isUploading.value = true
  try {
    const formData = new FormData()
    for (const file of files) {
      formData.append('files', file)
    }
    const docs = await $fetch('/api/documents/upload', {
      method: 'POST',
      body: formData,
    })
    if (docs.length > 0) {
      uploadedDoc.value = docs[0]
    }
    emit('uploaded', docs)
    if (fileInput.value) {
      fileInput.value.value = ''
    }
  }
  catch (error) {
    console.error('Upload failed:', error)
  }
  finally {
    isUploading.value = false
  }
}

defineExpose({ uploadedDoc })
</script>

<template>
  <div>
    <div
      class="rounded-xl border-2 border-dashed p-8 text-center transition-all cursor-pointer"
      :class="{
        'border-primary bg-primary/5': isDragOver,
        'border-border hover:border-muted-foreground/30 hover:bg-muted/50': !isDragOver && !uploadedDoc,
        'border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20': uploadedDoc && !isDragOver,
        'opacity-50 pointer-events-none': isUploading,
      }"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
      @click="!uploadedDoc && openFilePicker()"
    >
      <input
        ref="fileInput"
        type="file"
        :accept="acceptedTypes"
        multiple
        class="hidden"
        @change="onFileSelect"
      >

      <div v-if="isUploading" class="py-4">
        <p class="text-sm font-medium text-muted-foreground animate-pulse">
          {{ t('documents.uploading') }}
        </p>
      </div>

      <div v-else-if="uploadedDoc" class="py-4">
        <p class="text-sm font-medium text-emerald-700 dark:text-emerald-400 mb-1">
          {{ t('documents.fileReady') }}
        </p>
        <p class="text-sm text-muted-foreground font-mono">
          {{ uploadedDoc.fileName }}
        </p>
      </div>

      <div v-else class="py-4">
        <p class="text-lg font-medium mb-1">
          {{ t('documents.dropFiles') }}
        </p>
        <p class="text-sm text-muted-foreground mb-4">
          {{ t('documents.fileTypes') }}
        </p>
        <UIButton type="button" variant="outline" size="sm" @click.stop="openFilePicker">
          {{ t('documents.browseFiles') }}
        </UIButton>
      </div>
    </div>

    <slot name="actions" />
  </div>
</template>
