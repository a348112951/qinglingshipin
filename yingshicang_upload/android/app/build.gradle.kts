plugins {
    id("com.android.application")
}

android {
    namespace = "com.yingshicang.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.yingshicang.app"
        minSdk = 21
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // 让 release 也用默认调试签名，保证能直接安装（空壳演示）
    signingConfig = signingConfigs.getByName("debug")
}

dependencies {
    // 轻量 HTTP 服务器：手机扫码访问电视、推送链接
    implementation("org.nanohttpd:nanohttpd:2.3.1")
}
