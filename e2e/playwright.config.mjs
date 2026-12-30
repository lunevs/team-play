import {defineConfig} from '@playwright/test'

export default defineConfig({
  testDir:'.',
  outputDir:'results/artifacts',
  timeout:120_000,
  fullyParallel:true,
  forbidOnly:!!process.env.CI,
  retries:0,
  workers:Number(process.env.WORKERS??4),
  reporter:[['list'],['json',{outputFile:'results/report.json'}]],
  use:{
    baseURL:process.env.BASE_URL??'http://web:8080',
    browserName:'chromium',
    viewport:{width:1920,height:1080},
    locale:'ru-RU',
    actionTimeout:10_000,
    screenshot:'only-on-failure'
  }
})
