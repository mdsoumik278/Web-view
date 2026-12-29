package __PACKAGE__

import android.Manifest
import android.content.ContentUris
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileNotFoundException

class StillwaveMediaStoreModule(
  private val appContext: ReactApplicationContext
) : ReactContextBaseJavaModule(appContext) {
  override fun getName() = "StillwaveMediaStore"

  @ReactMethod
  fun getAudioTracks(promise: Promise) {
    try {
      requireAudioPermission()
      val usesVolumeNames = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
      val collection = if (usesVolumeNames) {
        MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
      } else {
        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
      }
      val projection = arrayOf(
        MediaStore.Audio.Media._ID,
        MediaStore.Audio.Media.DISPLAY_NAME,
        MediaStore.Audio.Media.TITLE,
        MediaStore.Audio.Media.ARTIST,
        MediaStore.Audio.Media.ALBUM,
        MediaStore.Audio.Media.DURATION,
        MediaStore.Audio.Media.MIME_TYPE
      ) + if (usesVolumeNames) arrayOf(MediaStore.MediaColumns.VOLUME_NAME) else emptyArray()
      val cursor = appContext.contentResolver.query(
        collection,
        projection,
        null,
        null,
        "${MediaStore.Audio.Media.TITLE} COLLATE NOCASE ASC"
      ) ?: throw IllegalStateException("MediaStore returned no audio cursor.")

      val tracks = Arguments.createArray()
      cursor.use {
        val idColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
        val nameColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME)
        val titleColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
        val artistColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
        val albumColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
        val durationColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
        val mimeTypeColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)
        val volumeColumn = if (usesVolumeNames) {
          it.getColumnIndexOrThrow(MediaStore.MediaColumns.VOLUME_NAME)
        } else {
          -1
        }

        while (it.moveToNext()) {
          val id = it.getLong(idColumn)
          val volumeName = if (usesVolumeNames) {
            it.getString(volumeColumn).orEmpty().ifBlank { MediaStore.VOLUME_EXTERNAL }
          } else {
            MediaStore.VOLUME_EXTERNAL
          }
          val itemCollection = if (usesVolumeNames) {
            MediaStore.Audio.Media.getContentUri(volumeName)
          } else {
            collection
          }
          val title = it.getString(titleColumn).orEmpty()
          val name = it.getString(nameColumn).orEmpty().ifBlank { title }
          val track = Arguments.createMap()
          track.putString("id", if (usesVolumeNames) "$volumeName:$id" else id.toString())
          track.putString("name", name)
          track.putString("title", title)
          track.putString("artist", it.getString(artistColumn).orEmpty())
          track.putString("album", it.getString(albumColumn).orEmpty())
          track.putDouble("duration", it.getLong(durationColumn).toDouble() / 1000)
          track.putString("mimeType", it.getString(mimeTypeColumn))
          track.putString("uri", ContentUris.withAppendedId(itemCollection, id).toString())
          tracks.pushMap(track)
        }
      }
      promise.resolve(tracks)
    } catch (error: SecurityException) {
      promise.reject("E_MEDIA_STORE_PERMISSION", "Music and audio permission is required.", error)
    } catch (error: Exception) {
      promise.reject("E_MEDIA_STORE_SCAN", "Could not scan local audio files.", error)
    }
  }

  @ReactMethod
  fun canReadAudioUri(uriString: String, promise: Promise) {
    try {
      val uri = Uri.parse(uriString)
      val readable = when (uri.scheme) {
        "content" -> {
          requireAudioPermission()
          appContext.contentResolver.openAssetFileDescriptor(uri, "r")?.use { true } ?: false
        }
        "file" -> uri.path?.let { File(it).canRead() } ?: false
        else -> false
      }
      promise.resolve(readable)
    } catch (error: SecurityException) {
      promise.reject("E_AUDIO_PERMISSION", "Music and audio permission is required.", error)
    } catch (error: FileNotFoundException) {
      promise.resolve(false)
    } catch (error: Exception) {
      promise.reject("E_AUDIO_URI", "Could not open the selected audio source.", error)
    }
  }

  private fun requireAudioPermission() {
    val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      Manifest.permission.READ_MEDIA_AUDIO
    } else {
      Manifest.permission.READ_EXTERNAL_STORAGE
    }
    if (appContext.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
      throw SecurityException("Music and audio permission has not been granted.")
    }
  }
}
