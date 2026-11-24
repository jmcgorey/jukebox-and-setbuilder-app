<script setup lang="ts">
// Placeholder audience page for M0: proves the web app can reach the API and the database.
import type { HealthResponse } from '@jukebox/shared';
import { onMounted, ref } from 'vue';
import { ApiRequestError, getHealth } from '../api.ts';

const health = ref<HealthResponse>();
const errorMessage = ref<string>();
const loading = ref(true);

onMounted(async () => {
  try {
    health.value = await getHealth();
  } catch (err) {
    errorMessage.value = err instanceof ApiRequestError ? err.message : 'Something went wrong.';
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <main class="page">
    <h1>Jukebox</h1>
    <p v-if="loading">Checking the server…</p>
    <p v-else-if="errorMessage" class="status status--error">{{ errorMessage }}</p>
    <dl v-else-if="health" class="status">
      <dt>Database</dt>
      <dd>Connected</dd>
      <dt>Database time</dt>
      <dd>{{ new Date(health.database.serverTime).toLocaleString() }}</dd>
      <dt>Performers</dt>
      <dd>{{ health.database.performerCount }}</dd>
    </dl>
    <p><RouterLink to="/dashboard">Performer dashboard</RouterLink></p>
  </main>
</template>
