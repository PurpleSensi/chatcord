plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.chatcord.app"
    compileSdk = 35
    defaultConfig {
        val preview = providers.gradleProperty("preview").orNull == "true"
        applicationId = if (preview) "com.chatcord.app.preview162" else "com.chatcord.app"
        manifestPlaceholders["appTitle"] = if (preview) "Chatcord 16.2" else "Chatcord"
        minSdk = 26
        targetSdk = 35
        versionCode = 19
        versionName = "1.6.2"
    }
    buildTypes { release { isMinifyEnabled = false } }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.github.webrtc-sdk:android:150.7871.10")
}
