<script lang="ts">
  interface Props {
    onimported?: () => void;
  }

  let { onimported }: Props = $props();

  let fileInput: HTMLInputElement;
  let isDragging: boolean = false;
  
  type UploadStatus = "idle" | "uploading" | "success" | "error";
  let status: UploadStatus = "idle";
  let progress: number = 0;
  let errorMessage: string = "";

  const uploadEndpoint: string = "/api/musician/sets/import";
  const acceptedType: string = ".zip";

  const triggerPicker = (): void => fileInput.click();

  const handleFiles = (files: FileList | null): void => {
    if (!files || files.length === 0) return;
    
    const file = files[0];
    if (file && file.name.toLowerCase().endsWith(".zip")) {
      uploadFile(file);
    } else {
      showError("File must be a .zip");
    }
  };

  function showError(msg: string) {
    status = "error";
    errorMessage = msg;
    resetAfterDelay();
  }

  function uploadFile(file: File): void {
    status = "uploading";
    progress = 0;
    errorMessage = "";

    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e: ProgressEvent) => {
      if (e.lengthComputable) {
        progress = Math.round((e.loaded / e.total) * 100);
      }
    });

    xhr.addEventListener("load", () => {
      // Handle non-200 responses (404, 500, etc.)
      if (xhr.status >= 200 && xhr.status < 300) {
        status = "success";
        onimported?.();
        resetAfterDelay();
      } else {
        let message = `Error ${xhr.status}: ${xhr.statusText || 'Upload failed'}`;
        if (xhr.responseText) {
          try {
            const response = JSON.parse(xhr.responseText) as { errorMessage?: string };
            message = response.errorMessage || xhr.responseText;
          } catch {
            message = xhr.responseText;
          }
        }
        showError(message);
      }
    });

    xhr.addEventListener("error", () => {
      showError("Network Error");
    });

    xhr.open("POST", uploadEndpoint);
    xhr.send(formData);
  }

  function resetAfterDelay(): void {
    setTimeout(() => {
      status = "idle";
      progress = 0;
    }, 5000);
  }
</script>

<input
  type="file"
  accept={acceptedType}
  bind:this={fileInput}
  on:change={(e) => handleFiles((e.target as HTMLInputElement).files)}
  style="display: none;"
/>

<button
  type="button"
  class="upload-zone"
  class:dragging={isDragging}
  class:uploading={status === 'uploading'}
  class:error={status === 'error'}
  on:click={triggerPicker}
  on:dragover|preventDefault={() => (isDragging = true)}
  on:dragleave|preventDefault={() => (isDragging = false)}
  on:drop|preventDefault={(e) => { isDragging = false; handleFiles(e.dataTransfer?.files || null); }}
  disabled={status === 'uploading'}
>
  {#if status === "uploading"}
    <div class="progress-bar" style="width: {progress}%"></div>
  {/if}

  <div class="content-wrapper">
    <span class="label">
      {#if status === "uploading"}
        Uploading {progress}%
      {:else if status === "success"}
        Import Complete!
      {:else if status === "error"}
        {errorMessage}
      {:else}
        {isDragging ? "Drop to Import" : "Import .zip Playlist"}
      {/if}
    </span>
    
    {#if status === "error"}
      <small class="retry-hint">Click to try again</small>
    {/if}
  </div>
</button>

<style>
  .upload-zone {
    position: relative;
    overflow: hidden;
    padding: 2rem;
    border: 2px dashed var(--sg-border);
    background: var(--sg-surface);
    cursor: pointer;
    border-radius: 8px;
    width: 100%;
    max-width: 360px;
    min-height: 80px;
    transition: all 0.2s ease;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    color: var(--sg-text);
  }

  .upload-zone:hover {
    border-color: var(--sg-border-strong);
    background: var(--sg-surface-hover);
  }

  .upload-zone.dragging {
    border-color: var(--sg-accent);
    background: var(--sg-border-subtle);
    transform: scale(1.02);
  }

  .upload-zone.error {
    border-color: var(--sg-danger);
    background: var(--ed-danger-bg);
    color: var(--sg-danger);
  }

  .progress-bar {
    position: absolute;
    top: 0;
    left: 0;
    height: 100%;
    background-color: var(--sg-accent);
    transition: width 0.1s ease-out;
    z-index: 1;
  }

  .content-wrapper {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    pointer-events: none;
  }

  .label {
    font-weight: 600;
    font-size: 1rem;
    color: var(--sg-text);
  }

  .retry-hint {
    font-size: 0.85rem;
    opacity: 0.7;
    margin-top: 4px;
    color: var(--sg-text-muted);
  }

  .upload-zone:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
