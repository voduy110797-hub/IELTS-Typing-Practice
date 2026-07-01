import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { Paragraph, LeaderboardEntry } from "./src/types";

// Seed data to make the app work immediately with high quality paragraphs
const defaultParagraphs: Paragraph[] = [
  {
    id: "ielts-writing-task1-1",
    title: "IELTS Task 1: UK Fast Food Consumption (1970 - 1990)",
    text: "The line graph illustrates the consumption of three different kinds of fast food—hamburgers, fish and chips, and pizza—by teenagers in the UK between 1970 and 1990. Hamburger consumption saw a dramatic rise over the twenty-year period, climbing from relatively low levels to become the most popular choosing among young people. Conversely, fish and chips, which started as the premier choice in 1970, experienced a steady decline despite a brief recovery in the mid-1980s. Pizza consumption displayed a gradual upward trend, showing that teenagers. Overall, the era marked a significant shift in eating habits, with hamburger and pizza consumption growing rapidly, whilst traditional fish and chips lost their dominance amongst British youth.",
    textType: "Task 1",
    timeLimit: 300,
    createdAt: new Date().toISOString()
  },
  {
    id: "ielts-writing-task2-1",
    title: "IELTS Task 2: Higher Education vs Vocational Skills",
    text: "Some people believe that the main aim of higher education should be to provide graduates with the specific knowledge and skills required to succeed in their future careers. Others, however, argue that a university education should focus on academic enrichment and personal development, regardless of future employment prospects. In my opinion, while vocational preparation is undoubtedly essential, higher education must maintain a balanced approach that nurtures critical thinking, problem-solving, and intellectual curiosity. A purely vocational focus narrows a student's horizon and limits their adaptability in a rapidly evolving job market. Conversely, students equipped with broad academic principles are better prepared to adapt to career changes. Therefore, universities should strive to bridge these two views, offering vocational relevancy alongside a strong foundational academic framework.",
    textType: "Task 2",
    timeLimit: 600,
    createdAt: new Date().toISOString()
  },
  {
    id: "ielts-writing-task2-2",
    title: "IELTS Task 2: Technological Impact on Communication",
    text: "The relentless expansion of digital technology has profoundly altered how human beings communicate, socialize, and build relationships. On one hand, social media sites and messaging apps connect people instantly across vast geographical distances, fostering global networks. On the other hand, critics argue that these virtual connections are superficial and can lead to severe isolation, as physical face-to-face interaction declines. In my view, technology is a double-edged sword. While it provides unprecedented convenience, it can diminish the depth and authenticity of interpersonal bonds if used excessively. Ultimately, individuals must find a healthy equilibrium by utilizing digital channels for logistics, whilst dedicating uninterrupted offline time to sustain meaningful relationships with family and friends.",
    textType: "Task 2",
    timeLimit: 600,
    createdAt: new Date().toISOString()
  }
];

const DB_FILE = path.join(process.cwd(), "db.json");

interface DBStructure {
  paragraphs: Paragraph[];
  leaderboard: LeaderboardEntry[];
}

let dbState: DBStructure = {
  paragraphs: [...defaultParagraphs],
  leaderboard: []
};

// Simple helper to load db
function loadDatabase() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(data);
      if (parsed.paragraphs && Array.isArray(parsed.paragraphs)) {
        dbState.paragraphs = parsed.paragraphs;
      }
      if (parsed.leaderboard && Array.isArray(parsed.leaderboard)) {
        dbState.leaderboard = parsed.leaderboard;
      }
      console.log("Database loaded successfully from file:", DB_FILE);
    } else {
      saveDatabase();
    }
  } catch (error) {
    console.error("Failed to load database, using defaults:", error);
  }
}

// Simple helper to save db
function saveDatabase() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(dbState, null, 2), "utf-8");
  } catch (error) {
    console.error("Failed to save database to file:", error);
  }
}

// Load it immediately on start
loadDatabase();

async function startServer() {
  const app = express();
  app.use(express.json());

  // Use a secret passcode defined in environment or a fallback
  const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || "ielts123";

  // Public: Get all paragraphs
  app.get("/api/paragraphs", (req, res) => {
    res.json(dbState.paragraphs);
  });

  // Public: Add to leaderboard
  app.post("/api/leaderboard", (req, res) => {
    const { paragraphId, name, wpm, accuracy, errorsCount, timeSpent } = req.body;

    if (!paragraphId || !name || typeof wpm !== "number" || typeof accuracy !== "number") {
      res.status(400).json({ error: "Missing required leaderboard entry fields" });
      return;
    }

    const paragraph = dbState.paragraphs.find(p => p.id === paragraphId);
    if (!paragraph) {
      res.status(404).json({ error: "Paragraph not found" });
      return;
    }

    const newEntry: LeaderboardEntry = {
      id: "entry_" + Math.random().toString(36).substring(2, 11),
      paragraphId,
      paragraphTitle: paragraph.title,
      name: name.trim() || "Anonymous",
      wpm: Math.round(wpm),
      accuracy: Math.round(accuracy),
      errorsCount: errorsCount || 0,
      timeSpent: timeSpent || 0,
      createdAt: new Date().toISOString()
    };

    dbState.leaderboard.push(newEntry);
    
    // Sort and limit: Sort leaderboard entries of each paragraph? Or global?
    // Let's keep all entries but sort them beautifully in UI.
    saveDatabase();

    res.json({ success: true, entry: newEntry });
  });

  // Public: Get leaderboard
  app.get("/api/leaderboard", (req, res) => {
    const { paragraphId } = req.query;
    let filtered = dbState.leaderboard;
    if (paragraphId) {
      filtered = dbState.leaderboard.filter(e => e.paragraphId === paragraphId);
    }
    // Sort by WPM descending, then accuracy descending, then errorsCount ascending
    filtered.sort((a, b) => {
      if (b.wpm !== a.wpm) return b.wpm - a.wpm;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return a.errorsCount - b.errorsCount;
    });
    res.json(filtered);
  });

  // Admin authentication check
  app.post("/api/admin/verify", (req, res) => {
    const { passcode } = req.body;
    if (passcode === ADMIN_PASSCODE) {
      res.json({ success: true, passcodeVal: passcode });
    } else {
      res.status(401).json({ success: false, error: "Incorrect admin passcode" });
    }
  });

  // Admin: Create paragraph
  app.post("/api/paragraphs", (req, res) => {
    const passcode = req.headers.authorization?.replace("Bearer ", "");
    if (passcode !== ADMIN_PASSCODE) {
      res.status(401).json({ error: "Unauthorized access" });
      return;
    }

    const { title, text, textType, timeLimit } = req.body;
    if (!title || !text) {
      res.status(400).json({ error: "Title and content text are required" });
      return;
    }

    const newParagraph: Paragraph = {
      id: "p_" + Math.random().toString(36).substring(2, 11),
      title: title.trim(),
      text: text.trim(),
      textType: textType || "Task 2",
      timeLimit: Number(timeLimit) || 300,
      createdAt: new Date().toISOString()
    };

    dbState.paragraphs.unshift(newParagraph);
    saveDatabase();

    res.json({ success: true, paragraph: newParagraph });
  });

  // Admin: Delete paragraph
  app.delete("/api/paragraphs/:id", (req, res) => {
    const passcode = req.headers.authorization?.replace("Bearer ", "");
    if (passcode !== ADMIN_PASSCODE) {
      res.status(401).json({ error: "Unauthorized access" });
      return;
    }

    const { id } = req.params;
    const initialLength = dbState.paragraphs.length;
    dbState.paragraphs = dbState.paragraphs.filter(p => p.id !== id);

    if (dbState.paragraphs.length === initialLength) {
      res.status(404).json({ error: "Paragraph not found" });
      return;
    }

    // Also remove leaderboard entries for this paragraph to clean up
    dbState.leaderboard = dbState.leaderboard.filter(e => e.paragraphId !== id);

    saveDatabase();
    res.json({ success: true });
  });

  // API Config: Get public admin info (such as the default passcode if running in local sandbox for easy teacher discovery, but we don't leak secrets)
  app.get("/api/config", (req, res) => {
    // Only return if it's the default "ielts123" to help local developers / testers, so they don't get stuck.
    res.json({
      defaultPasscodeUsed: ADMIN_PASSCODE === "ielts123"
    });
  });

  // Vite Integration & Static Middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
