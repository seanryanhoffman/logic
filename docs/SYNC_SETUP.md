# Switching on sync

Sync is built and tested, but it's switched off until it has a Supabase project to talk to. This page is what's left, in order. Nothing here costs money or creates an account.

## WHAT I RECOMMEND

*Use the Supabase project you already have.* Your account has one free project ("seanhoff561's Project"), which another app of yours uses (it has `userdata` and `chat` tables). The logic app would add two new tables, `logic_reviews` and `logic_practice` (your written lines, drills and readings), with their own rules, and touch nothing else. One project instead of two also means it's used more often, so the free tier's pause after a quiet week happens less. The other choice is a second free project just for this app; the steps are the same, plus creating it.

## STEP 1: TELL CLAUDE "GO AHEAD WITH SYNC"

Claude then adds the tables from the two files in `supabase/migrations/` to the project, puts the project's address and its publishable key into `src/sync/config.ts` (both are meant to be public; the tables' rules let each signed-in person reach only their own records), and publishes the app.

## STEP 2: TWO SETTINGS IN THE SUPABASE DASHBOARD

Claude's tools can't change sign-in settings, so these two are yours. Open https://supabase.com/dashboard, pick the project, then:

1. Authentication, then URL Configuration. Under "Redirect URLs", click "Add URL" and enter `https://seanryanhoffman.github.io/logic/`. Save. This lets the sign-in link come back to the logic app. It doesn't change your other app's settings.
2. Authentication, then Emails (sometimes called Email Templates), then "Magic Link". Add this line to the message body: `Or type this code in the app: {{ .Token }}`. Save. This puts a 6-digit code in the email, which the iPhone needs: a link tapped in Mail opens Safari, not the home-screen app, so on the phone you type the code instead. If your other app also signs in by email, its emails get this line too; it's harmless.

## STEP 3: SIGN IN ON EACH DEVICE

In the app, Settings, then Sync: enter your email, then tap the link (laptop) or type the code (iPhone). Each device sends what the other is missing; nothing is ever overwritten or deleted. Keep exporting a backup now and then anyway.
