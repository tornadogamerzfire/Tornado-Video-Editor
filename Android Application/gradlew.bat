@if "%DEBUG%"=="" @echo off
@rem Gradle wrapper batch script
@rem Honors JAVA_HOME so a JDK selected for Android is used even when an older
@rem java.exe appears earlier on PATH.
setlocal
set DIRNAME=%~dp0
set CLASSPATH=%DIRNAME%gradle\wrapper\gradle-wrapper.jar
if not exist "%CLASSPATH%" (
    echo Gradle wrapper jar not found. Run `gradle wrapper` once with Gradle installed,
    echo or ensure internet access so the wrapper can download the distribution.
    exit /b 1
)

if defined JAVA_HOME (
    if not exist "%JAVA_HOME%\bin\java.exe" (
        echo ERROR: JAVA_HOME is set to "%JAVA_HOME%" but "%JAVA_HOME%\bin\java.exe" was not found.
        echo        Set JAVA_HOME to a JDK 17 or newer installation.
        exit /b 1
    )
    set "JAVA_EXE=%JAVA_HOME%\bin\java.exe"
) else (
    set "JAVA_EXE=java"
)

"%JAVA_EXE%" -classpath "%CLASSPATH%" org.gradle.wrapper.GradleWrapperMain %*
exit /b %ERRORLEVEL%
