package com.springs.calc.ui

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * 專案管理的資料：專案 → 規格項目（狀態、備註、版本記錄）。存在 APP 私有資料夾的 projects.json，
 * 格式與網頁版相同（SI 單位、同樣的欄位），匯出的 .springproj.json 兩邊互通。
 */
class ProjectStore(private val file: File) {
    var rev by mutableIntStateOf(0)
        private set
    private var root: JSONObject = readRoot()

    private fun readRoot(): JSONObject {
        val o = runCatching { JSONObject(file.readText()) }.getOrNull()
        return if (o != null && o.optJSONArray("projects") != null) o else JSONObject().put("v", 1).put("projects", JSONArray())
    }

    private fun save() {
        runCatching { file.writeText(root.toString()) }
        rev++
    }

    private fun arr(): JSONArray = root.getJSONArray("projects")
    private fun now() = System.currentTimeMillis()
    private fun newId() = UUID.randomUUID().toString().take(8)

    fun projects(): List<JSONObject> {
        val r = rev
        if (r < 0) return emptyList()
        val a = arr()
        return (0 until a.length()).map { a.getJSONObject(it) }.sortedByDescending { it.optLong("updated") }
    }

    fun find(id: String?): JSONObject? = projects().firstOrNull { it.optString("id") == id }

    fun items(p: JSONObject): List<JSONObject> {
        val a = p.getJSONArray("items")
        return (0 until a.length()).map { a.getJSONObject(it) }.sortedByDescending { it.optLong("updated") }
    }

    fun newProject(name: String): String {
        val id = newId(); val t = now()
        arr().put(JSONObject().put("id", id).put("name", name).put("note", "").put("created", t).put("updated", t).put("items", JSONArray()))
        save(); return id
    }

    fun setName(p: JSONObject, name: String) { p.put("name", name); p.put("updated", now()); save() }
    fun setNote(p: JSONObject, note: String) { p.put("note", note); p.put("updated", now()); save() }

    fun deleteProject(p: JSONObject) {
        val a = arr(); val keep = JSONArray()
        for (i in 0 until a.length()) if (a.getJSONObject(i).optString("id") != p.optString("id")) keep.put(a.getJSONObject(i))
        root.put("projects", keep); save()
    }

    /** 同專案內同分頁、同名的規格會被更新，舊內容放進版本記錄（最近 10 版） */
    fun store(p: JSONObject, name: String, tab: Int, data: JSONObject) {
        val t = now(); val its = p.getJSONArray("items")
        var hit: JSONObject? = null
        for (i in 0 until its.length()) { val x = its.getJSONObject(i); if (x.optString("name") == name && x.optInt("tab") == tab) hit = x }
        if (hit != null) {
            if (hit.getJSONObject("data").toString() != data.toString()) {
                pushHist(hit, hit.optLong("updated"), hit.getJSONObject("data"))
                hit.put("data", data); hit.put("updated", t)
            }
        } else {
            its.put(JSONObject().put("id", newId()).put("name", name).put("tab", tab).put("status", 0).put("note", "")
                .put("data", data).put("updated", t).put("hist", JSONArray()))
        }
        p.put("updated", t); save()
    }

    private fun pushHist(it: JSONObject, t: Long, data: JSONObject) {
        val old = it.optJSONArray("hist") ?: JSONArray()
        val out = JSONArray().put(JSONObject().put("t", t).put("data", data))
        for (i in 0 until minOf(old.length(), 9)) out.put(old.get(i))
        it.put("hist", out)
    }

    fun setStatus(p: JSONObject, it: JSONObject, s: Int) { it.put("status", s); p.put("updated", now()); save() }
    fun setItemNote(p: JSONObject, it: JSONObject, n: String) { it.put("note", n); p.put("updated", now()); save() }
    fun renameItem(p: JSONObject, it: JSONObject, n: String) { it.put("name", n); p.put("updated", now()); save() }

    fun duplicate(p: JSONObject, it: JSONObject) {
        val c = JSONObject(it.toString())
        c.put("id", newId()); c.put("name", it.optString("name") + "（複製）"); c.put("status", 0); c.put("updated", now()); c.put("hist", JSONArray())
        p.getJSONArray("items").put(c); p.put("updated", now()); save()
    }

    fun deleteItem(p: JSONObject, it: JSONObject) {
        val a = p.getJSONArray("items"); val keep = JSONArray()
        for (i in 0 until a.length()) if (a.getJSONObject(i).optString("id") != it.optString("id")) keep.put(a.getJSONObject(i))
        p.put("items", keep); p.put("updated", now()); save()
    }

    fun restore(p: JSONObject, it: JSONObject, index: Int) {
        val h = it.optJSONArray("hist") ?: return
        val pick = h.optJSONObject(index) ?: return
        val rest = JSONArray()
        for (i in 0 until h.length()) if (i != index) rest.put(h.get(i))
        it.put("hist", rest)
        pushHist(it, it.optLong("updated"), it.getJSONObject("data"))
        it.put("data", pick.getJSONObject("data")); it.put("updated", now()); p.put("updated", it.optLong("updated")); save()
    }

    fun exportText(p: JSONObject): String =
        JSONObject().put("format", "springproject").put("version", 1).put("project", p).toString(1)

    /** 匯入網頁版或 APP 匯出的專案檔；失敗丟出例外 */
    fun importText(text: String): String {
        val o = JSONObject(text)
        require(o.optString("format") == "springproject") { "不是本程式匯出的專案檔" }
        val q = o.getJSONObject("project"); val src = q.getJSONArray("items")
        val items = JSONArray(); val t = now()
        for (i in 0 until src.length()) {
            val x = src.getJSONObject(i)
            val tab = x.getInt("tab"); require(tab in 0..3) { "檔案內容無效" }
            val c = JSONObject().put("id", newId()).put("name", x.optString("name", "規格")).put("tab", tab)
                .put("status", x.optInt("status", 0).coerceIn(0, 3)).put("note", x.optString("note", ""))
                .put("data", x.getJSONObject("data")).put("updated", x.optLong("updated", t))
            val h = x.optJSONArray("hist") ?: JSONArray()
            val hh = JSONArray(); for (k in 0 until minOf(h.length(), 10)) hh.put(h.get(k))
            c.put("hist", hh); items.put(c)
        }
        val id = newId()
        arr().put(JSONObject().put("id", id).put("name", q.optString("name", "匯入的專案")).put("note", q.optString("note", ""))
            .put("created", t).put("updated", t).put("items", items))
        save(); return id
    }
}

private val STATUS = listOf("草稿", "審核中", "核准", "作廢")
private fun fmtTime(t: Long) = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.getDefault()).format(Date(t))

private class Ask(val title: String, val initial: String, val ok: (String) -> Unit)
private class Confirm(val msg: String, val ok: () -> Unit)
private fun cleanName(s: String) = s.trim().replace(Regex("[\\\\/:*?\"<>|]"), "_")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProjectScreen(
    store: ProjectStore, io: FileIo, tabNow: Int, tabTitles: List<String>, defaultName: String,
    onLoad: (tab: Int, data: JSONObject, name: String) -> Unit, onClose: () -> Unit,
) {
    val ctx = LocalContext.current
    var viewId by rememberSaveable { mutableStateOf<String?>(null) }
    var histId by rememberSaveable { mutableStateOf<String?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var confirm by remember { mutableStateOf<Confirm?>(null) }
    var itemName by rememberSaveable { mutableStateOf(defaultName) }
    var exporting by remember { mutableStateOf<JSONObject?>(null) }
    val p = store.find(viewId)

    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) runCatching {
            val text = ctx.contentResolver.openInputStream(uri)!!.bufferedReader().use { it.readText() }
            viewId = store.importText(text)
        }.onFailure { Toast.makeText(ctx, "無法讀取：${it.message}", Toast.LENGTH_LONG).show() }
    }
    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val proj = exporting
        if (uri != null && proj != null) runCatching {
            ctx.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(store.exportText(proj).toByteArray()) }
        }.onSuccess { Toast.makeText(ctx, "已匯出", Toast.LENGTH_SHORT).show() }
            .onFailure { Toast.makeText(ctx, "匯出失敗：${it.message}", Toast.LENGTH_LONG).show() }
        exporting = null
    }

    BackHandler { if (viewId != null) { viewId = null; histId = null } else onClose() }
    Scaffold(
        topBar = {
            TopAppBar(title = { Text(p?.optString("name") ?: "專案管理") },
                navigationIcon = { IconButton(onClick = { if (viewId != null) { viewId = null; histId = null } else onClose() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "返回") } })
        },
    ) { pad ->
        Column(Modifier.padding(pad).padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (p == null) {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("一個專案可放多個彈簧規格，每個規格有狀態、備註與版本記錄。資料存在這支手機；要備份或換裝置請用匯出／匯入。", style = MaterialTheme.typography.bodySmall)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { ask = Ask("專案名稱", "新專案") { n -> val c = cleanName(n); if (c.isNotEmpty()) viewId = store.newProject(c) } }) { Text("＋ 新增專案") }
                            OutlinedButton(onClick = { importLauncher.launch(arrayOf("application/json", "application/octet-stream", "text/plain", "*/*")) }) { Text("匯入專案…") }
                        }
                    }
                }
                val list = store.projects()
                if (list.isEmpty()) Text("還沒有專案。按「新增專案」開始。", style = MaterialTheme.typography.bodySmall)
                list.forEach { q ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(q.optString("name"), style = MaterialTheme.typography.titleMedium)
                            Text("${q.getJSONArray("items").length()} 個規格｜最後修改 ${fmtTime(q.optLong("updated"))}", style = MaterialTheme.typography.bodySmall)
                            Button(onClick = { viewId = q.optString("id") }) { Text("開啟") }
                        }
                    }
                }
            } else {
                val items = store.items(p)
                val summary = STATUS.mapIndexed { i, n -> n to items.count { it.optInt("status") == i } }.filter { it.second > 0 }
                    .joinToString("、") { "${it.first} ${it.second}" }.ifEmpty { "尚無規格" }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { ask = Ask("專案名稱", p.optString("name")) { n -> val c = cleanName(n); if (c.isNotEmpty()) store.setName(p, c) } }) { Text("改名") }
                    OutlinedButton(onClick = { exporting = p; exportLauncher.launch(cleanName(p.optString("name")).ifEmpty { "專案" } + ".springproj.json") }) { Text("匯出") }
                    OutlinedButton(onClick = { confirm = Confirm("確定刪除專案「${p.optString("name")}」與其中 ${items.size} 個規格？此動作無法復原。") { store.deleteProject(p); viewId = null } }) { Text("刪除") }
                }
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${items.size} 個規格（$summary）", style = MaterialTheme.typography.bodyMedium)
                        Text(if (p.optString("note").isEmpty()) "（無專案備註）" else p.optString("note"), style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(onClick = { ask = Ask("專案備註", p.optString("note")) { n -> store.setNote(p, n) } }) { Text("編輯備註") }
                    }
                }
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("把目前這一頁存入專案", style = MaterialTheme.typography.titleMedium)
                        Text("目前分頁：${tabTitles.getOrElse(tabNow) { "" }}。名稱與此專案內同分頁的規格相同時，會更新該規格並把舊內容放進版本記錄（保留最近 10 版）。", style = MaterialTheme.typography.bodySmall)
                        OutlinedTextField(itemName, { itemName = it }, singleLine = true, label = { Text("規格名稱") }, modifier = Modifier.fillMaxWidth())
                        Button(onClick = {
                            val n = cleanName(itemName)
                            val snap = io.snaps[tabNow]
                            if (n.isEmpty()) Toast.makeText(ctx, "請輸入規格名稱", Toast.LENGTH_SHORT).show()
                            else if (snap == null) Toast.makeText(ctx, "這一頁還沒有可存的內容", Toast.LENGTH_SHORT).show()
                            else { store.store(p, n, tabNow, snap()); io.name = n; Toast.makeText(ctx, "已存入專案", Toast.LENGTH_SHORT).show() }
                        }) { Text("存入專案") }
                    }
                }
                Text("規格", style = MaterialTheme.typography.titleMedium)
                if (items.isEmpty()) Text("這個專案還沒有規格。到計算頁輸入後，回到這裡按「存入專案」。", style = MaterialTheme.typography.bodySmall)
                items.forEach { it ->
                    val id = it.optString("id"); val hist = it.optJSONArray("hist") ?: JSONArray()
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(it.optString("name"), style = MaterialTheme.typography.titleMedium)
                            Text("${tabTitles.getOrElse(it.optInt("tab")) { "" }}｜${STATUS.getOrElse(it.optInt("status")) { "" }}｜更新 ${fmtTime(it.optLong("updated"))}", style = MaterialTheme.typography.bodySmall)
                            if (it.optString("note").isNotEmpty()) Text(it.optString("note"), style = MaterialTheme.typography.bodySmall)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = { onLoad(it.optInt("tab"), it.getJSONObject("data"), it.optString("name")) }) { Text("載入") }
                                var menu by remember { mutableStateOf(false) }
                                Box {
                                    OutlinedButton(onClick = { menu = true }) { Text("狀態") }
                                    DropdownMenu(menu, { menu = false }) {
                                        STATUS.forEachIndexed { i, n -> DropdownMenuItem(text = { Text(n) }, onClick = { menu = false; store.setStatus(p, it, i) }) }
                                    }
                                }
                                OutlinedButton(onClick = { histId = if (histId == id) null else id }) { Text("版本（${hist.length()}）") }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = { ask = Ask("備註", it.optString("note")) { n -> store.setItemNote(p, it, n) } }) { Text("備註") }
                                OutlinedButton(onClick = { ask = Ask("規格名稱", it.optString("name")) { n -> val c = cleanName(n); if (c.isNotEmpty()) store.renameItem(p, it, c) } }) { Text("改名") }
                                OutlinedButton(onClick = { store.duplicate(p, it) }) { Text("複製") }
                                OutlinedButton(onClick = { confirm = Confirm("確定刪除規格「${it.optString("name")}」？") { store.deleteItem(p, it) } }) { Text("刪除") }
                            }
                            if (histId == id) {
                                if (hist.length() == 0) Text("還沒有舊版本", style = MaterialTheme.typography.bodySmall)
                                for (i in 0 until hist.length()) {
                                    val h = hist.getJSONObject(i)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                                        Text(fmtTime(h.optLong("t")), style = MaterialTheme.typography.bodySmall)
                                        TextButton(onClick = { confirm = Confirm("還原到 ${fmtTime(h.optLong("t"))} 的版本？目前內容會放進版本記錄。") { store.restore(p, it, i) } }) { Text("還原此版") }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    ask?.let { a ->
        var text by remember(a) { mutableStateOf(a.initial) }
        AlertDialog(onDismissRequest = { ask = null }, title = { Text(a.title) },
            text = { OutlinedTextField(text, { text = it }, modifier = Modifier.fillMaxWidth()) },
            confirmButton = { TextButton(onClick = { ask = null; a.ok(text) }) { Text("確定") } },
            dismissButton = { TextButton(onClick = { ask = null }) { Text("取消") } })
    }
    confirm?.let { c ->
        AlertDialog(onDismissRequest = { confirm = null }, title = { Text("請確認") }, text = { Text(c.msg) },
            confirmButton = { TextButton(onClick = { confirm = null; c.ok() }) { Text("確定") } },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("取消") } })
    }
}
