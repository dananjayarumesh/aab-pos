import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { configureSession } from './api'
import { useAuthStore } from './stores/auth'
import { useAdminStore } from './stores/admin'
import './styles.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// Expired or revoked tokens end the session and send the user back to sign in.
const auth = useAuthStore(pinia)
configureSession('bo', {
  getToken: () => auth.token,
  onUnauthorized: () => {
    auth.clear()
    void router.push({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
  },
})

const admin = useAdminStore(pinia)
configureSession('admin', {
  getToken: () => admin.token,
  onUnauthorized: () => {
    admin.clear()
    void router.push({ name: 'admin-login' })
  },
})

app.mount('#app')
