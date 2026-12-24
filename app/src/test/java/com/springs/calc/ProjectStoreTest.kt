package com.springs.calc

import com.springs.calc.ui.ProjectStore
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ProjectStoreTest {
    @get:Rule val tmp = TemporaryFolder()

    private fun data(d: Double) = JSONObject().put("d", d).put("od", 16.0)

    @Test fun storeUpdateRestoreAndPersist() {
        val f = tmp.newFile("projects.json")
        val s = ProjectStore(f)
        val id = s.newProject("案子A")
        val p = s.find(id)!!
        s.store(p, "規格1", 0, data(2.0))
        s.store(p, "規格1", 0, data(3.0))          // 同名同分頁 → 更新，舊版進版本記錄
        s.store(p, "規格1", 0, data(3.0))          // 內容沒變 → 不增加版本
        s.store(p, "規格1", 1, data(1.0))          // 不同分頁 → 另一個規格
        var items = s.items(p)
        assertEquals(2, items.size)
        val a = items.first { it.getInt("tab") == 0 }
        assertEquals(3.0, a.getJSONObject("data").getDouble("d"), 1e-12)
        assertEquals(1, a.getJSONArray("hist").length())
        s.restore(p, a, 0)
        assertEquals(2.0, a.getJSONObject("data").getDouble("d"), 1e-12)
        assertEquals(1, a.getJSONArray("hist").length())   // 目前內容（3.0）放進版本記錄
        // 重新讀檔仍在
        val s2 = ProjectStore(f)
        assertEquals(1, s2.projects().size)
        items = s2.items(s2.projects()[0]); assertEquals(2, items.size)
    }

    @Test fun historyKeepsTenAndStatusDuplicateDelete() {
        val s = ProjectStore(tmp.newFile("p2.json"))
        val p = s.find(s.newProject("X"))!!
        for (i in 0..14) s.store(p, "n", 2, data(i.toDouble()))
        val it0 = s.items(p)[0]
        assertEquals(10, it0.getJSONArray("hist").length())
        s.setStatus(p, it0, 2); assertEquals(2, it0.getInt("status"))
        s.duplicate(p, it0); assertEquals(2, s.items(p).size)
        assertTrue(s.items(p).any { it.getString("name") == "n（複製）" && it.getInt("status") == 0 })
        s.deleteItem(p, it0); assertEquals(1, s.items(p).size)
        s.deleteProject(p); assertEquals(0, s.projects().size)
    }

    @Test fun exportThenImportRoundTrip() {
        val a = ProjectStore(tmp.newFile("a.json"))
        val p = a.find(a.newProject("導出"))!!
        a.store(p, "k", 2, data(2.2)); a.setStatus(p, a.items(p)[0], 1)
        val text = a.exportText(p)
        val b = ProjectStore(tmp.newFile("b.json"))
        val id = b.importText(text)
        val q = b.find(id)!!
        assertEquals("導出", q.getString("name"))
        val it = b.items(q)[0]
        assertEquals(1, it.getInt("status")); assertEquals(2, it.getInt("tab")); assertEquals(2.2, it.getJSONObject("data").getDouble("d"), 1e-12)
        try { b.importText("""{"format":"springcalc"}"""); throw AssertionError("應該拒絕") } catch (e: IllegalArgumentException) { }
    }
}
