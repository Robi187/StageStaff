<script setup></script>

<template>
  <div class="app-shell">
    <div class="blob blob-1" aria-hidden="true"></div>
    <div class="blob blob-2" aria-hidden="true"></div>
    <!-- keyed by path so /schichten/2026/12 → /schichten/2027/1 loads fresh data -->
    <RouterView :key="$route.path" />
  </div>
</template>

<style>
.app-shell {
  min-height: 100vh;
  min-height: 100dvh;
  position: relative;
  overflow-x: hidden; /* fallback */
  overflow-x: clip;   /* clips the blobs without becoming a scroll container */
}

.blob {
  position: fixed;
  border-radius: 50%;
  pointer-events: none;
  z-index: 0;
}

/* Radial gradients look the same as a blurred circle but cost nothing to paint
   (filter: blur(120px) on fixed layers made scrolling janky on phones) */
.blob-1 {
  width: 900px;
  height: 900px;
  background: radial-gradient(circle, rgba(203, 187, 160, 0.05) 0%, rgba(203, 187, 160, 0) 65%);
  top: -450px;
  right: -400px;
}

.blob-2 {
  width: 800px;
  height: 800px;
  background: radial-gradient(circle, rgba(203, 187, 160, 0.04) 0%, rgba(203, 187, 160, 0) 65%);
  bottom: -400px;
  left: -350px;
}
</style>
