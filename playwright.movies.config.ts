import {defineConfig,devices} from '@playwright/test'
export default defineConfig({
 testDir:'./tests/e2e-movies',
 workers:1,retries:0,reporter:'list',
 use:{baseURL:'http://127.0.0.1:4187',...devices['Desktop Chrome']},
 webServer:{command:'./node_modules/.bin/vite preview --host 127.0.0.1 --port 4187 --strictPort',url:'http://127.0.0.1:4187/',reuseExistingServer:false,timeout:30000},
})
