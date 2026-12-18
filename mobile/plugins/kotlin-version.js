// Plugin local : force la version 1.9.25 du plugin Kotlin pour Gradle (Expo SDK 52).
// La ligne classpath du fichier généré n'indique pas de version : Gradle prend alors 1.9.24.
// On impose donc la version dans le bloc buildscript de android/build.gradle.
const { withProjectBuildGradle } = require('@expo/config-plugins')

const BLOC_FORCE = `    configurations.classpath {
        resolutionStrategy {
            force 'org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.25'
        }
    }
`

module.exports = (config) =>
  withProjectBuildGradle(config, (modConfig) => {
    const contenu = modConfig.modResults.contents
    if (contenu.includes('kotlin-gradle-plugin:1.9.25')) {
      return modConfig
    }
    if (!/buildscript\s*\{\s*\n/.test(contenu)) {
      throw new Error('Bloc buildscript introuvable dans android/build.gradle : le plugin kotlin-version doit être adapté.')
    }
    modConfig.modResults.contents = contenu.replace(/buildscript\s*\{\s*\n/, (debut) => debut + BLOC_FORCE)
    return modConfig
  })
