# Atlas · Exportador de personajes

Módulo gratuito para Foundry VTT que permite al Director de Juego exportar personajes de un mundo de D&D 5e en JSON e importarlos en **Atlas**, el grimorio y gestor de campañas. Exporta fichas, equipo y conjuros de forma selectiva, sin modificar el actor.

## Instalar y actualizar

Compatible con Foundry VTT 13–14 y D&D 5e 5.3.3 o superior; desarrollado y probado en la versión 14 del entorno local.

1. Desde la configuración de Foundry VTT, abre **Add-on Modules** → **Install Module**.
2. Pega el siguiente enlace en **Manifest URL**:

   https://github.com/waflex/atlas-actor-export/releases/latest/download/module.json

3. Instala el módulo. Entra al mundo D&D 5e y actívalo desde **Manage Modules**.
4. Para actualizar, vuelve a la pantalla de módulos de Foundry y busca las actualizaciones del módulo. Reinicia o recarga el mundo si Foundry lo solicita.

## Uso

En el directorio de Actores, haz clic derecho en un personaje jugador y selecciona **Atlas: Descargar personaje (JSON)**. En Atlas, abre su ficha de personaje y utiliza el botón de importar datos de Foundry.

Incluye atributos, habilidades, puntos de golpe, CA, competencia, equipo identificado, clases, especie, trasfondo, dotes, conjuros y actividades. Los ataques y daños usan valores derivados que Foundry ya ha preparado cuando están disponibles. No se realizan tiradas. Los campos narrativos del propietario que existan pueden incluirse; se prefiere la biografía pública.

## Carpeta compartida y sincronización (optativas)

El modo normal descarga el archivo en tu navegador como `Nombre del personaje - Atlas.json`. Las instantáneas de carpeta compartida comienzan por el nombre legible del personaje: `Nombre del personaje - atlas-actor-<mundo>-<actor>-<fechaUTC>-<token>.json`. Conservan el identificador técnico completo para sincronizar sin confundir personajes con nombres iguales. Requieren una versión de Atlas compatible con este formato; los archivos anteriores también se conservan. Para sincronizar con una instancia de Atlas que administra el DM:

- Habilita **Carpeta compartida** en la configuración del módulo. El valor predeterminado es .atlas-exports, relativo al directorio Data de Foundry. La carpeta debe empezar por punto.
- Desde el menú contextual de un actor, selecciona **Atlas: Exportar a carpeta compartida**.
- Si deseas sincronizar automáticamente, habilita el ajuste correspondiente y activa el actor expresamente desde su menú contextual. Solo el GM activo conectado exportará ese actor cuando cambie.
- Monta esta carpeta como solo lectura en Atlas; no la expongas mediante un servidor web. La privacidad de FilePicker oculta la carpeta en el explorador, no constituye un control de acceso HTTP. Verifica que el proxy no sirva archivos ocultos.
- Cada instantánea tiene un nombre único por mundo, actor y fecha. El módulo no elimina copias anteriores: limpia las antiguas cuando ya no las necesites.

## Privacidad

Solo el DM puede iniciar exportaciones. El módulo copia una lista de campos expresamente permitidos, omite notas del DM, flags, información de cuentas y objetos no identificados, y elimina bloques HTML secretos u ocultos. No hace conexiones directas a Atlas ni a servicios externos. El JSON es un archivo que contiene información del personaje, incluida biografía permitida; revísalo y compártelo únicamente con quien corresponda. Ningún dato de campañas o jugadores reales está incluido en este repositorio.

## Desarrollo

Ejecuta las pruebas con Node.js 20 o superior:

    node --test tests/*.test.mjs

Para preparar una versión, actualiza la versión y el enlace de descarga del module.json, haz commit y publica una etiqueta vX.Y.Z. La acción de GitHub valida las pruebas y el manifiesto, genera el ZIP y publica una release con los dos archivos requeridos por el instalador.

Código publicado bajo licencia MIT. Este proyecto no está afiliado a Foundry Gaming LLC ni Wizards of the Coast LLC.
