

/* =================================
   DAILY TRACKER
================================= */


/* =================================
   DATE FUNCTIONS
================================= */

function getDateKey(date) {

    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatTime(timestamp) {

    return new Date(timestamp).toLocaleTimeString(
        "en-US",
        {
            hour: "numeric",
            minute: "2-digit",
            hour12: true
        }
    );
}

function formatDuration(minutes) {

    const hours = Math.floor(minutes / 60);

    const remainingMinutes = minutes % 60;

    return `${hours}h ${remainingMinutes}m`;
}

function createSleepId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const SLEEP_DURATION_RULE = "minus-10-v1";
let recoveryTimer = null;

function readStoredJson(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch (error) {
        console.warn(`Ignoring invalid saved ${key} data.`, error);
        return fallback;
    }
}


/* =================================
   DAILY CHECKLIST
================================= */

const today = getDateKey(new Date());
let selectedDateKey = today;
document.getElementById("today-date").textContent = new Date().toLocaleDateString("en-US", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
});

function createTaskId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const fallbackTaskEmojis = [
    "🏃", "🧘", "💧", "🛒", "🧹", "📝", "🎨", "🎸", "🍎", "🧺", "🧽", "🚶", "🙏", "🌱", "💊", "📖", "🎧", "🧑‍🍳", "🚴", "🏊", "⚽", "🎯", "🛏️", "🌞", "🧠", "🐕", "🧼", "🍳", "🪴", "🎹", "🧵", "🚗", "🧑‍💻", "🧾", "🛠️", "🧴", "🥗", "🦷", "🧸", "💌", "🪙", "🌿", "🧩", "🍵", "🪥", "🎓", "🪟", "🧑‍🎨", "🧑‍🔧", "🧑‍🌾"
];

function chooseUniqueTaskEmoji(name, usedEmojis) {
    const normalized = name.toLocaleLowerCase();
    const known = [
        [/gym|workout|exercise|lift/, "🏋️"], [/chicken/, "🍗"], [/study|school|class|learn/, "📚"],
        [/read|book/, "📖"], [/run|jog/, "🏃"], [/meditat|yoga/, "🧘"], [/water|drink/, "💧"],
        [/cook|meal|food/, "🍳"], [/walk/, "🚶"], [/cycle|bike/, "🚴"], [/swim/, "🏊"], [/clean/, "🧹"]
    ].find(([pattern]) => pattern.test(normalized));
    if (known && !usedEmojis.has(known[1])) return known[1];
    return fallbackTaskEmojis.find(emoji => !usedEmojis.has(emoji)) || "🔹";
}

const defaultTasks = [
    { name: "Gym", emoji: "🏋️", frequencyTarget: 1, frequencyPeriod: "day" },
    { name: "Chicken", emoji: "🍗", frequencyTarget: 1, frequencyPeriod: "day" },
    { name: "Study", emoji: "📚", frequencyTarget: 1, frequencyPeriod: "day" }
];
let taskCatalog = readStoredJson("taskCatalog", null);
if (!Array.isArray(taskCatalog)) {
    taskCatalog = defaultTasks.map(task => ({ id: createTaskId(), ...task, createdDate: today }));
} else {
    const usedEmojis = new Set();
    taskCatalog = taskCatalog
        .filter(task => task && typeof task.name === "string")
        .slice(0, 50)
        .map(task => {
            const name = task.name.trim().slice(0, 48);
            let emoji = typeof task.emoji === "string" && task.emoji.trim() ? task.emoji.trim().slice(0, 8) : "";
            if (!emoji || usedEmojis.has(emoji)) emoji = chooseUniqueTaskEmoji(name, usedEmojis);
            usedEmojis.add(emoji);
            return {
                id: typeof task.id === "string" && /^[0-9]+-[a-z0-9]+$/i.test(task.id) ? task.id : createTaskId(),
                name,
                emoji,
                createdDate: isValidDateKey(task.createdDate) ? task.createdDate : today,
                frequencyTarget: Number.isSafeInteger(task.frequencyTarget) && task.frequencyTarget >= 1 && task.frequencyTarget <= 10 ? task.frequencyTarget : 1,
                frequencyPeriod: ["day", "week", "month"].includes(task.frequencyPeriod) ? task.frequencyPeriod : "day"
            };
        })
        .filter(task => task.name);
}
let editingTaskId = null;

let taskCompletions = readStoredJson("taskCompletions", {});
if (!taskCompletions || typeof taskCompletions !== "object" || Array.isArray(taskCompletions)) taskCompletions = {};
Object.keys(taskCompletions).forEach(date => {
    const values = taskCompletions[date];
    if (!isValidDateKey(date) || !values || typeof values !== "object" || Array.isArray(values)) {
        delete taskCompletions[date];
        return;
    }
    Object.keys(values).forEach(id => {
        if (!/^[0-9]+-[a-z0-9]+$/i.test(id)) {
            delete values[id];
            return;
        }
        if (typeof values[id] === "boolean") {
            values[id] = values[id] ? 1 : 0;
        }
        if (!Number.isSafeInteger(values[id]) || values[id] < 0 || values[id] > 20) {
            delete values[id];
            return;
        }
        const task = taskCatalog.find(item => item.id === id);
        const limit = task && task.frequencyPeriod === "day" ? task.frequencyTarget : 1;
        if (values[id] > limit) values[id] = limit;
    });
});

function saveTaskCatalog() {
    localStorage.setItem("taskCatalog", JSON.stringify(taskCatalog));
    scheduleRecoverySnapshot();
}

function saveTaskCompletions() {
    localStorage.setItem("taskCompletions", JSON.stringify(taskCompletions));
    scheduleRecoverySnapshot();
}

function taskDailyLimit(task) {
    return task.frequencyPeriod === "day" ? task.frequencyTarget : 1;
}

function getTaskCompletions(dateKey, taskId) {
    return Number(taskCompletions[dateKey] && taskCompletions[dateKey][taskId]) || 0;
}

function countEligibleTaskDays(task, startKey, endKey) {
    const cursor = new Date(`${startKey}T12:00:00`);
    const end = new Date(`${endKey}T12:00:00`);
    let count = 0;
    while (cursor <= end) {
        count++;
        cursor.setDate(cursor.getDate() + 1);
    }
    return count;
}

function taskGoalForRange(task, startKey, endKey, weeks = null) {
    if (task.frequencyPeriod === "day") {
        return task.frequencyTarget * countEligibleTaskDays(task, startKey, endKey);
    }
    if (task.frequencyPeriod === "week") {
        return task.frequencyTarget * (weeks ? weeks.length : 1);
    }
    return task.frequencyTarget;
}

function formatTaskGoalScore(count, goal) {
    return goal > 0 ? `${count}/${goal}` : String(count);
}

function setTaskCompletions(task, dateKey, value, reopenDayDetails = false) {
    const nextValue = Math.max(0, Math.min(taskDailyLimit(task), value));
    if (!taskCompletions[dateKey]) taskCompletions[dateKey] = {};
    taskCompletions[dateKey][task.id] = nextValue;
    saveTaskCompletions();
    renderTaskList();
    renderTaskStatistics();
    renderSleepDashboard();
    if (reopenDayDetails) openCalendarSleepEditor(dateKey);
}

function createTaskCheckSlots(task, dateKey, inDayDetails = false) {
    const count = getTaskCompletions(dateKey, task.id);
    const limit = taskDailyLimit(task);
    const slots = document.createElement("span");
    slots.className = `task-check-slots${inDayDetails ? " day-task-check-slots" : ""}`;
    for (let index = 0; index < limit; index++) {
        const checkbox = document.createElement("input");
        checkbox.className = "task-checkbox";
        checkbox.type = "checkbox";
        checkbox.checked = index < count;
        checkbox.setAttribute("aria-label", `${task.name}, completion ${index + 1} of ${limit}`);
        checkbox.title = `${task.frequencyTarget} per ${task.frequencyPeriod}`;
        checkbox.addEventListener("change", () => {
            const currentCount = getTaskCompletions(dateKey, task.id);
            const nextCount = checkbox.checked ? Math.min(limit, currentCount + 1) : Math.max(0, currentCount - 1);
            setTaskCompletions(task, dateKey, nextCount, inDayDetails);
        });
        slots.append(checkbox);
    }
    return slots;
}

function renderTaskList() {
    const dateLabel = new Date(`${selectedDateKey}T12:00:00`).toLocaleDateString("en-US", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    document.getElementById("selected-date-label").textContent = dateLabel;

    const list = document.getElementById("task-list");
    const tasksForDate = taskCatalog;
    list.replaceChildren();

    if (!tasksForDate.length) {
        const empty = document.createElement("p");
        empty.className = "task-empty";
        empty.textContent = "Your list is empty. Add a task above to get started.";
        list.append(empty);
        return;
    }

    tasksForDate.forEach(task => {
        if (editingTaskId === task.id) {
            const form = document.createElement("form");
            form.className = "task-edit-row";
            const emojiInput = document.createElement("input");
            emojiInput.className = "form-control task-edit-emoji";
            emojiInput.type = "text";
            emojiInput.maxLength = 8;
            emojiInput.value = task.emoji;
            emojiInput.setAttribute("aria-label", `Emoji for ${task.name}`);
            const frequencyInput = document.createElement("input");
            frequencyInput.className = "form-control task-edit-frequency";
            frequencyInput.type = "number";
            frequencyInput.min = "1";
            frequencyInput.max = "10";
            frequencyInput.step = "1";
            frequencyInput.value = String(task.frequencyTarget);
            frequencyInput.setAttribute("aria-label", "Completion target");
            const periodSelect = document.createElement("select");
            periodSelect.className = "form-control task-edit-period";
            periodSelect.setAttribute("aria-label", "Completion period");
            [["day", "per day"], ["week", "per week"], ["month", "per month"]].forEach(([value, label]) => {
                const option = document.createElement("option");
                option.value = value;
                option.textContent = label;
                option.selected = task.frequencyPeriod === value;
                periodSelect.append(option);
            });
            const nameInput = document.createElement("input");
            nameInput.className = "form-control task-edit-name";
            nameInput.type = "text";
            nameInput.maxLength = 48;
            nameInput.value = task.name;
            nameInput.setAttribute("aria-label", "Task name");
            const save = document.createElement("button");
            save.className = "save-button";
            save.type = "submit";
            save.textContent = "Save";
            const cancel = document.createElement("button");
            cancel.className = "cancel-button";
            cancel.type = "button";
            cancel.textContent = "Cancel";
            const error = document.createElement("span");
            error.className = "task-edit-error";
            cancel.addEventListener("click", () => {
                editingTaskId = null;
                renderTaskList();
            });
            form.addEventListener("submit", event => {
                event.preventDefault();
                const nextName = nameInput.value.trim().slice(0, 48);
                const nextEmoji = emojiInput.value.trim().slice(0, 8);
                const nextFrequency = Number(frequencyInput.value);
                const nextPeriod = periodSelect.value;
                if (!nextName || !nextEmoji) {
                    error.textContent = "Enter a task name and an emoji.";
                    return;
                }
                if (!Number.isSafeInteger(nextFrequency) || nextFrequency < 1 || nextFrequency > 10 || !["day", "week", "month"].includes(nextPeriod)) {
                    error.textContent = "Set a completion goal from 1 to 10 and choose its period.";
                    return;
                }
                if (taskCatalog.some(item => item.id !== task.id && item.name.toLocaleLowerCase() === nextName.toLocaleLowerCase())) {
                    error.textContent = "That task name is already in your list.";
                    return;
                }
                if (taskCatalog.some(item => item.id !== task.id && item.emoji === nextEmoji)) {
                    error.textContent = "That emoji is already assigned. Choose another one.";
                    return;
                }
                task.name = nextName;
                task.emoji = nextEmoji;
                task.frequencyTarget = nextFrequency;
                task.frequencyPeriod = nextPeriod;
                Object.entries(taskCompletions).forEach(([date, values]) => {
                    const limit = taskDailyLimit(task);
                    if (values[task.id] > limit) values[task.id] = limit;
                });
                editingTaskId = null;
                saveTaskCompletions();
                saveTaskCatalog();
                renderTaskList();
                renderTaskStatistics();
                renderSleepDashboard();
            });
            form.append(emojiInput, nameInput, frequencyInput, periodSelect, save, cancel, error);
            list.append(form);
            window.requestAnimationFrame(() => nameInput.focus());
            return;
        }

        const count = getTaskCompletions(selectedDateKey, task.id);
        const limit = taskDailyLimit(task);
        const row = document.createElement("div");
        row.className = `task-row${count >= limit ? " completed" : count > 0 ? " in-progress" : ""}`;
        const main = document.createElement("div");
        main.className = "task-main";
        const nameGroup = document.createElement("span");
        nameGroup.className = "task-main-copy";
        const name = document.createElement("span");
        name.className = "task-name";
        name.textContent = task.name;
        const schedule = document.createElement("small");
        schedule.className = "task-schedule-label";
        schedule.textContent = `${task.frequencyTarget} per ${task.frequencyPeriod}`;
        nameGroup.append(name, schedule);
        const emoji = document.createElement("span");
        emoji.className = "task-emoji";
        emoji.textContent = task.emoji;
        emoji.setAttribute("aria-hidden", "true");
        main.append(createTaskCheckSlots(task, selectedDateKey), emoji, nameGroup);
        const countLabel = document.createElement("span");
        countLabel.className = "task-count-label";
        countLabel.textContent = limit > 1 ? `${count}/${limit}` : "";
        countLabel.setAttribute("aria-hidden", "true");
        const remove = document.createElement("button");
        remove.className = "task-remove";
        remove.type = "button";
        remove.textContent = "Remove";
        remove.dataset.removeTask = task.id;
        remove.setAttribute("aria-label", `Remove task ${task.name}`);
        const edit = document.createElement("button");
        edit.className = "task-edit-button";
        edit.type = "button";
        edit.textContent = "Edit";
        edit.dataset.editTask = task.id;
        edit.setAttribute("aria-label", `Edit ${task.name}`);
        row.append(main, countLabel, edit, remove);
        list.append(row);
    });
}

let taskEmojiManuallyChanged = false;
document.getElementById("task-add-form").addEventListener("submit", event => {
    event.preventDefault();
    const input = document.getElementById("new-task-name");
    const emojiInput = document.getElementById("new-task-emoji");
    const frequencyInput = document.getElementById("new-task-frequency");
    const periodSelect = document.getElementById("new-task-period");
    const error = document.getElementById("task-form-error");
    const name = input.value.trim();
    const emoji = emojiInput.value.trim().slice(0, 8) || "✨";
    const frequencyTarget = Number(frequencyInput.value);
    const frequencyPeriod = periodSelect.value;
    if (!name) return;
    error.textContent = "";
    if (taskCatalog.some(task => task.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        error.textContent = "That task is already in your list.";
        input.focus();
        return;
    }
    if (taskCatalog.some(task => task.emoji === emoji)) {
        error.textContent = "That emoji is already assigned. Pick a different one.";
        emojiInput.focus();
        return;
    }
    if (!Number.isSafeInteger(frequencyTarget) || frequencyTarget < 1 || frequencyTarget > 10 || !["day", "week", "month"].includes(frequencyPeriod)) {
        error.textContent = "Set a completion goal from 1 to 10 and choose its period.";
        frequencyInput.focus();
        return;
    }
    if (taskCatalog.length >= 50) {
        error.textContent = "You can have up to 50 checklist items.";
        return;
    }
    taskCatalog.push({ id: createTaskId(), name: name.slice(0, 48), emoji, createdDate: selectedDateKey, frequencyTarget, frequencyPeriod });
    saveTaskCatalog();
    input.value = "";
    emojiInput.value = chooseUniqueTaskEmoji("", new Set(taskCatalog.map(task => task.emoji)));
    frequencyInput.value = "1";
    periodSelect.value = "day";
    taskEmojiManuallyChanged = false;
    renderTaskList();
    renderTaskStatistics();
    renderSleepDashboard();
});

document.getElementById("new-task-emoji").addEventListener("input", () => {
    taskEmojiManuallyChanged = true;
});
document.getElementById("new-task-name").addEventListener("input", event => {
    if (taskEmojiManuallyChanged) return;
    const usedEmojis = new Set(taskCatalog.map(task => task.emoji));
    document.getElementById("new-task-emoji").value = chooseUniqueTaskEmoji(event.target.value, usedEmojis);
});

document.getElementById("task-list").addEventListener("click", event => {
    const editButton = event.target.closest("[data-edit-task]");
    if (editButton) {
        editingTaskId = editButton.dataset.editTask;
        renderTaskList();
        return;
    }
    const button = event.target.closest("[data-remove-task]");
    if (!button) return;
    const task = taskCatalog.find(item => item.id === button.dataset.removeTask);
    if (!task || !window.confirm(`Remove “${task.name}” and its saved checkmarks from all days?`)) return;
    taskCatalog = taskCatalog.filter(item => item.id !== task.id);
    if (editingTaskId === task.id) editingTaskId = null;
    Object.values(taskCompletions).forEach(checks => delete checks[task.id]);
    saveTaskCatalog();
    saveTaskCompletions();
    renderTaskList();
    renderTaskStatistics();
    renderSleepDashboard();
});

function countTaskActivity(startDate, endDate) {
    const result = { total: 0, activeDays: 0, byTask: {} };
    taskCatalog.forEach(task => { result.byTask[task.id] = 0; });
    Object.entries(taskCompletions).forEach(([date, checks]) => {
        if (date < startDate || date > endDate) return;
        let dayTotal = 0;
        taskCatalog.forEach(task => {
            const count = Number(checks[task.id]) || 0;
            if (count > 0) {
                result.total += count;
                result.byTask[task.id] += count;
                dayTotal++;
            }
        });
        if (dayTotal) result.activeDays++;
    });
    return result;
}

function renderTaskStatistics() {
    const now = new Date();
    const monthDate = new Date(now.getFullYear(), now.getMonth() + dashboardMonthOffset, 1);
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();
    const monthStartKey = getDateKey(monthDate);
    const monthEndKey = getDateKey(new Date(year, month, daysInMonth));
    const weekCount = Math.ceil((firstDay + daysInMonth) / 7);
    const firstWeekStart = new Date(year, month, 1 - firstDay);
    const weeks = Array.from({ length: weekCount }, (_, index) => {
        const start = new Date(firstWeekStart);
        start.setDate(start.getDate() + index * 7);
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        return { start, end, startKey: getDateKey(start), endKey: getDateKey(end), counts: {} };
    });
    const monthly = countTaskActivity(monthStartKey, monthEndKey);
    Object.entries(taskCompletions).forEach(([dateKey, checks]) => {
        const week = weeks.find(item => dateKey >= item.startKey && dateKey <= item.endKey);
        if (!week) return;
        taskCatalog.forEach(task => {
            const count = Number(checks[task.id]) || 0;
            if (count > 0) {
                week.counts[task.id] = (week.counts[task.id] || 0) + count;
            }
        });
    });
    const root = document.getElementById("task-statistics-result");
    root.replaceChildren();

    const totals = document.createElement("p");
    totals.className = "task-stats-summary";
    totals.textContent = `Each week runs Sunday through Saturday. Month total counts only ${monthDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}.`;
    root.append(totals);
    const scroller = document.createElement("div");
    scroller.className = "task-frequency-scroll";
    scroller.setAttribute("role", "region");
    scroller.setAttribute("aria-label", "Task completions by week for this month");
    const table = document.createElement("table");
    table.className = "task-frequency-table";
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    const taskHeading = document.createElement("th");
    taskHeading.scope = "col";
    taskHeading.textContent = "Task";
    headerRow.append(taskHeading);
    weeks.forEach((week, index) => {
        const heading = document.createElement("th");
        heading.scope = "col";
        heading.textContent = `Week ${index + 1}`;
        const range = document.createElement("small");
        const startLabel = week.start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        const endLabel = week.end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        range.textContent = `${startLabel}–${endLabel}`;
        heading.append(range);
        headerRow.append(heading);
    });
    const monthHeading = document.createElement("th");
    monthHeading.scope = "col";
    monthHeading.textContent = "Month total";
    headerRow.append(monthHeading);
    thead.append(headerRow);
    table.append(thead);
    const body = document.createElement("tbody");
    if (!taskCatalog.length) {
        const empty = document.createElement("p");
        empty.className = "task-empty";
        empty.textContent = "Add a task to start seeing activity here.";
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");
        emptyCell.colSpan = weeks.length + 2;
        emptyCell.append(empty);
        emptyRow.append(emptyCell);
        body.append(emptyRow);
    } else {
        taskCatalog.forEach(task => {
            const row = document.createElement("tr");
            const emoji = document.createElement("span");
            emoji.className = "task-stat-emoji";
            emoji.textContent = task.emoji;
            emoji.setAttribute("aria-hidden", "true");
            const nameGroup = document.createElement("span");
            nameGroup.className = "task-frequency-name-group";
            const name = document.createElement("span");
            name.className = "task-stat-name";
            name.textContent = task.name;
            const goalLabel = document.createElement("small");
            goalLabel.className = "task-frequency-goal";
            goalLabel.textContent = `${task.frequencyTarget} per ${task.frequencyPeriod}`;
            nameGroup.append(name, goalLabel);
            const taskCell = document.createElement("th");
            taskCell.scope = "row";
            taskCell.className = "task-frequency-name";
            taskCell.append(emoji, nameGroup);
            row.append(taskCell);
            weeks.forEach(week => {
                const cell = document.createElement("td");
                const count = document.createElement("span");
                count.className = "task-frequency-count";
                const weekGoal = task.frequencyPeriod === "day"
                    ? taskGoalForRange(task, week.startKey, week.endKey)
                    : task.frequencyPeriod === "week" ? task.frequencyTarget : 0;
                count.textContent = formatTaskGoalScore(week.counts[task.id] || 0, weekGoal);
                cell.append(count);
                row.append(cell);
            });
            const monthCell = document.createElement("td");
            const monthCount = document.createElement("span");
            monthCount.className = "task-frequency-count month-total";
            monthCount.textContent = formatTaskGoalScore(monthly.byTask[task.id] || 0, taskGoalForRange(task, monthStartKey, monthEndKey, weeks));
            monthCell.append(monthCount);
            row.append(monthCell);
            body.append(row);
        });
    }
    table.append(body);
    scroller.append(table);
    root.append(scroller);
}


/* =================================
   SLEEP TRACKER
================================= */

const sleepButton =
    document.getElementById("sleep-button");

const sleepStatus =
    document.getElementById("sleep-status");

const latestSleepDetails =
    document.getElementById("latest-sleep-details");

const sleepResult =
    document.getElementById("sleep-result");


// Load ongoing sleep session

let sleepStart = localStorage.getItem("sleepStart");
if (sleepStart !== null && (!Number.isFinite(Number(sleepStart)) || Number(sleepStart) <= 0)) {
    localStorage.removeItem("sleepStart");
    sleepStart = null;
}


// Load complete sleep history

let sleepHistory = readStoredJson("sleepHistory", []);
if (!Array.isArray(sleepHistory)) sleepHistory = [];
sleepHistory = sleepHistory.filter(record =>
    record && isValidDateKey(record.date) &&
    Number.isFinite(record.sleepTime) && Number.isFinite(record.wakeTime) &&
    Number.isFinite(record.durationMinutes) && record.durationMinutes > 0
);
let migratedSleepHistory = false;
sleepHistory.forEach(record => {
    const hasUsableId = typeof record.id === "string" && /^[0-9]+-[a-z0-9]+$/i.test(record.id);
    if (!hasUsableId) {
        // Older records were 15 minutes short; intermediate records used exact time.
        if (record.durationRule !== SLEEP_DURATION_RULE) {
            record.durationMinutes += record.id ? -10 : 5;
        }
        record.id = createSleepId();
        migratedSleepHistory = true;
    }
    if (record.durationRule !== SLEEP_DURATION_RULE) {
        if (hasUsableId) record.durationMinutes -= 10;
        record.durationRule = SLEEP_DURATION_RULE;
        migratedSleepHistory = true;
    }
});

let sleepOverrides = readStoredJson("sleepOverrides", {});
if (!sleepOverrides || typeof sleepOverrides !== "object" || Array.isArray(sleepOverrides)) sleepOverrides = {};
Object.keys(sleepOverrides).forEach(date => {
    if (!isValidDateKey(date) || !Number.isSafeInteger(sleepOverrides[date]) || sleepOverrides[date] < 0 || sleepOverrides[date] > 1440) {
        delete sleepOverrides[date];
    }
});


// Save sleep history

function saveSleepHistory() {

    localStorage.setItem(
        "sleepHistory",
        JSON.stringify(sleepHistory)
    );
    scheduleRecoverySnapshot();
}

function saveSleepOverrides() {
    localStorage.setItem("sleepOverrides", JSON.stringify(sleepOverrides));
    scheduleRecoverySnapshot();
}

if (migratedSleepHistory) saveSleepHistory();


// Display sleep button status

function displaySleepStatus() {

    document.body.classList.toggle("night-mode", Boolean(sleepStart));
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute("content", sleepStart ? "#111827" : "#f6f7fb");

    if (sleepStart) {

        sleepStatus.textContent =
            "Your sleep session is in progress.";

        sleepButton.textContent =
            "I'm awake";

        sleepButton.classList.add("awake-mode");

    } else {

        sleepStatus.textContent =
            "Ready to track your sleep.";

        sleepButton.textContent =
            "I'm going to sleep";

        sleepButton.classList.remove("awake-mode");
    }
}


// Sleep button functionality

sleepButton.addEventListener("click", () => {

    // START SLEEPING

    if (!sleepStart) {

        sleepStart = Date.now();

        localStorage.setItem(
            "sleepStart",
            sleepStart
        );
        scheduleRecoverySnapshot();

        sleepStatus.textContent =
            "Sleep session started.";

    }

    // WAKE UP

    else {

        const wakeTime = Date.now();

        const actualDuration =
            wakeTime - Number(sleepStart);


        // Ignore sessions of 1 hour or less

        if (actualDuration > 60 * 60 * 1000) {


            const durationMinutes = Math.floor(actualDuration / 60000) - 10;


            // Create sleep record

            const record = {

                id: createSleepId(),

                date: getDateKey(
                    new Date(wakeTime)
                ),

                sleepTime: Number(sleepStart),

                wakeTime: wakeTime,

                durationMinutes: durationMinutes,
                durationRule: SLEEP_DURATION_RULE
            };


            // Save record

            sleepHistory.push(record);

            if (Object.prototype.hasOwnProperty.call(sleepOverrides, record.date)) {
                sleepOverrides[record.date] += durationMinutes;
                saveSleepOverrides();
            }

            saveSleepHistory();


            sleepStatus.textContent =
                "Sleep successfully recorded!";

        } else {

            sleepStatus.textContent =
                "Sleep session ignored (1 hour or less).";
        }


        // End sleep session

        localStorage.removeItem("sleepStart");
        scheduleRecoverySnapshot();

        sleepStart = null;
    }


    displaySleepStatus();

    renderLatestSleep();

    renderSleepDashboard();
});


/* =================================
   DAILY SLEEP CALCULATIONS
================================= */


// Calculate total sleep for a particular day

function getDailySleep(dateKey) {

    if (Object.prototype.hasOwnProperty.call(sleepOverrides, dateKey)) {
        return sleepOverrides[dateKey];
    }

    return sleepHistory

        .filter(record => record.date === dateKey)

        .reduce(
            (total, record) =>
                total + record.durationMinutes,
            0
        );
}


// Group sleep records by date

function getDailySleepRecords(records) {

    const dailyData = {};

    records.forEach(record => {

        if (!dailyData[record.date]) {

            dailyData[record.date] = 0;
        }

        dailyData[record.date] +=
            record.durationMinutes;
    });

    Object.entries(sleepOverrides).forEach(([date, minutes]) => {
        dailyData[date] = minutes;
    });

    return dailyData;
}


// Calculate exact average duration

function calculateAverage(records) {

    if (records.length === 0) {

        return "No data";
    }

    const totalMinutes = records.reduce(
        (total, record) =>
            total + record.durationMinutes,
        0
    );

    const averageMinutes = Math.round(totalMinutes / records.length);
    return formatDuration(averageMinutes);
}


/* =================================
   LATEST SLEEP DETAILS
================================= */

function renderLatestSleep() {

    const sleepDates = Array.from(new Set([
        ...sleepHistory.map(record => record.date),
        ...Object.keys(sleepOverrides)
    ])).sort();

    if (sleepDates.length === 0) {

        latestSleepDetails.innerHTML = `
            <p class="empty-state">No sleep records yet. Your latest night will appear here.</p>
        `;

        return;
    }


    const latestDate = sleepDates[sleepDates.length - 1];
    const latestDaySessions = sleepHistory
        .filter(record => record.date === latestDate)
        .sort((a, b) => a.sleepTime - b.sleepTime);
    const totalMinutes = getDailySleep(latestDate);
    const adjustedByUser = Object.prototype.hasOwnProperty.call(sleepOverrides, latestDate);


    latestSleepDetails.innerHTML = `

        <div class="latest-sleep-card">

            <h3>Latest sleep day</h3>
            <p class="session-list-title">${new Date(`${latestDate}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
            <p class="sleep-total">${formatDuration(totalMinutes)}</p>
            ${adjustedByUser ? '<p class="session-list-title">Daily total manually corrected</p>' : ""}
            ${latestDaySessions.length ? `<p class="session-list-title">${latestDaySessions.length > 1 ? `${latestDaySessions.length} sessions combined` : "Sleep session"}</p>` : ""}
            ${latestDaySessions.map(record => `
                <div class="sleep-session-line">
                    <span>${formatTime(record.sleepTime)} – ${formatTime(record.wakeTime)}</span>
                    <strong>${formatDuration(record.durationMinutes)}</strong>
                </div>
            `).join("")}

        </div>
    `;
}


/* =================================
   WEEKLY AND MONTHLY STATISTICS
================================= */

let dashboardMonthOffset = 0;

function renderSleepDashboard() {

    const now = new Date();
    const monthDate = new Date(now.getFullYear(), now.getMonth() + dashboardMonthOffset, 1);
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();


    // Group sessions by day

    const dailyRecords =
        getDailySleepRecords(sleepHistory);


    // Calendar week: a complete Sunday–Saturday span.
    const currentWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const currentWeekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() + 6);
    const weekStartKey = getDateKey(currentWeekStart);
    const weekEndKey = getDateKey(currentWeekEnd);
    const weeklyRecords = Object.entries(dailyRecords)
        .filter(([date]) => date >= weekStartKey && date <= weekEndKey)
        .map(([date, durationMinutes]) => ({ date, durationMinutes }));


    // MONTHLY RECORDS

    const monthlyRecords = Object.entries(
        dailyRecords
    )

        .filter(([date]) => {

            const recordDate = new Date(
                date + "T12:00:00"
            );

            return (
                recordDate.getMonth() === month &&
                recordDate.getFullYear() === year
            );
        })

        .map(([date, durationMinutes]) => ({

            date,
            durationMinutes

        }));


    // Calculate averages

    const weeklyAverage =
        calculateAverage(weeklyRecords);

    const monthlyAverage =
        calculateAverage(monthlyRecords);


    // Count days below 7 hours

    const belowSevenHours =
        monthlyRecords.filter(
            record => record.durationMinutes < 420
        ).length;


    /* =================================
       MONTHLY CALENDAR
    ================================= */

    const firstDay =
        new Date(year, month, 1).getDay();

    const daysInMonth =
        new Date(year, month + 1, 0).getDate();

    const calendarEmojisByDate = {};

    let calendarHTML = `

        <div class="calendar-title-row">
            <button class="month-nav" type="button" data-month-shift="-1" aria-label="Show previous month">‹</button>
            <h3 class="calendar-title">${monthDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3>
            <button class="month-nav" type="button" data-month-shift="1" aria-label="Show next month" ${dashboardMonthOffset >= 0 ? "disabled" : ""}>›</button>
        </div>

        <div class="sleep-calendar">

    `;


    // Weekday headings

    const weekdays = [
        "Sun", "Mon", "Tue",
        "Wed", "Thu", "Fri", "Sat"
    ];

    weekdays.forEach(day => {

        calendarHTML += `
            <div class="calendar-heading">
                ${day}
            </div>
        `;
    });


    // Empty spaces before first day

    for (let i = 0; i < firstDay; i++) {

        calendarHTML += `<div></div>`;
    }


    // Calendar dates

    for (let day = 1; day <= daysInMonth; day++) {

        const dateKey = getDateKey(
            new Date(year, month, day)
        );

        const dailyMinutes =
            dailyRecords[dateKey];
        const checks = taskCompletions[dateKey] || {};
        const tasksForDate = taskCatalog;
        const completedTasks = tasksForDate.filter(task => checks[task.id]);
        calendarEmojisByDate[dateKey] = completedTasks.map(task => task.emoji);
        const hasCompletedTasks = completedTasks.length > 0;
        const isSelected = dateKey === selectedDateKey;
        const isFutureDate = dateKey > today;


        let displayValue = "–";

        let colourClass = "";


        // Only if sleep record exists

        if (dailyMinutes !== undefined) {


            displayValue = (dailyMinutes / 60).toFixed(1) + "h";


            // Colour based on exact adjusted duration

            colourClass = dailyMinutes < 420 ? "sleep-red" : "sleep-green";
        }


        calendarHTML += `

            <button class="calendar-day ${colourClass} ${hasCompletedTasks ? "has-tasks" : ""} ${dateKey === getDateKey(now) ? "today" : ""} ${isSelected ? "selected" : ""} ${isFutureDate ? "future-date" : ""}" type="button" data-calendar-date="${dateKey}" aria-label="${dateKey}. Sleep ${dailyMinutes === undefined ? "not entered" : formatDuration(dailyMinutes)}." aria-pressed="${isSelected}" ${isFutureDate ? "disabled" : ""} ${dateKey === getDateKey(now) ? 'aria-current="date"' : ""}>
                <span>${day}</span>
                <strong class="calendar-sleep">${displayValue}</strong>
                <small class="calendar-emojis" data-calendar-emojis aria-hidden="true"></small>
            </button>

        `;
    }


    calendarHTML += `</div>`;


    // Calendar legend

    calendarHTML += `

        <div class="calendar-legend">

            <div class="legend-item">
                <span class="legend-dot red-dot"></span>
                Below 7h
            </div>

            <div class="legend-item">
                <span class="legend-dot green-dot"></span>
                7h or more
            </div>

            <div class="legend-item">
                <span class="legend-dot grey-dot"></span>
                No sleep saved
            </div>

        </div>

    `;


    /* =================================
       DISPLAY DASHBOARD
    ================================= */

    sleepResult.innerHTML = `

        <div class="sleep-statistics">


            <div class="sleep-stat-card">

                <h3>Week Average · Sun–Sat</h3>

                <p>${weeklyAverage}</p>

            </div>


            <div class="sleep-stat-card">

                <h3>Month Average</h3>

                <p>${monthlyAverage}</p>

            </div>


            <div class="sleep-stat-card below-seven">

                <h3>Days Below 7 Hours</h3>

                <p>${belowSevenHours}</p>

            </div>


        </div>


        ${calendarHTML}

        <div id="calendar-sleep-editor" class="calendar-sleep-editor" hidden>
            <div class="calendar-editor-heading">
                <div><p class="eyebrow">DAY DETAILS · EDIT HERE</p><h3 id="calendar-editor-date"></h3></div>
                <button class="calendar-editor-close" type="button" data-calendar-close aria-label="Close day details">×</button>
            </div>
            <div class="calendar-day-recap">
                <p class="eyebrow">TASKS · TAP TO UPDATE</p>
                <p id="calendar-edit-current-total" class="calendar-edit-current-total"></p>
                <div id="calendar-day-activity" class="calendar-day-activity"></div>
            </div>
            <details class="day-edit-menu">
                <summary aria-label="Show sleep editing options"><span aria-hidden="true">•••</span><span>Edit sleep</span></summary>
                <form id="calendar-sleep-form" class="calendar-sleep-form">
                    <label class="field-label">Total sleep</label>
                    <div class="sleep-total-fields">
                        <label><input id="calendar-sleep-hours" class="form-control" type="number" inputmode="numeric" min="0" max="24" step="1" required><span>hours</span></label>
                        <label><input id="calendar-sleep-minutes" class="form-control" type="number" inputmode="numeric" min="0" max="59" step="1" required><span>minutes</span></label>
                        <button class="save-button" type="submit">Save</button>
                    </div>
                    <p class="form-hint">The total you enter is saved exactly. Timer sessions still subtract 10 minutes each.</p>
                    <button class="text-button calendar-reset-button" type="button" data-calendar-reset ${Object.prototype.hasOwnProperty.call(sleepOverrides, selectedDateKey) ? "" : "disabled"}>Use tracked total</button>
                    <p id="calendar-sleep-error" class="form-error" role="status"></p>
                </form>
            </details>
        </div>

    `;

    sleepResult.querySelectorAll("[data-calendar-date]").forEach(dayButton => {
        const dateKey = dayButton.dataset.calendarDate;
        const emojiLine = dayButton.querySelector("[data-calendar-emojis]");
        if (emojiLine) {
            (calendarEmojisByDate[dateKey] || []).forEach(emoji => {
                const chip = document.createElement("span");
                chip.className = "calendar-emoji-chip";
                chip.textContent = emoji;
                emojiLine.append(chip);
            });
        }
        const checks = taskCompletions[dateKey] || {};
        const names = taskCatalog
            .filter(task => checks[task.id])
            .map(task => task.name);
        const sleep = dailyRecords[dateKey] === undefined ? "not entered" : formatDuration(dailyRecords[dateKey]);
        dayButton.setAttribute("aria-label", `${dateKey}. Sleep ${sleep}. Completed tasks: ${names.length ? names.join(", ") : "none"}.`);
    });
}

sleepResult.addEventListener("click", event => {
    const button = event.target.closest("[data-month-shift]");
    if (button) {
        if (button.disabled) return;
        dashboardMonthOffset = Math.min(0, dashboardMonthOffset + Number(button.dataset.monthShift));
        renderSleepDashboard();
        renderTaskStatistics();
        return;
    }
    if (event.target.closest("[data-calendar-close]")) {
        document.getElementById("calendar-sleep-editor").hidden = true;
        return;
    }
    if (event.target.closest("[data-calendar-reset]")) {
        if (!Object.prototype.hasOwnProperty.call(sleepOverrides, selectedDateKey)) return;
        if (!window.confirm("Remove this correction and use the sleep-tracker sessions for this day?")) return;
        delete sleepOverrides[selectedDateKey];
        saveSleepOverrides();
        renderLatestSleep();
        renderSleepDashboard();
        openCalendarSleepEditor(selectedDateKey);
        return;
    }
    const dayButton = event.target.closest("[data-calendar-date]");
    if (!dayButton) return;
    selectedDateKey = dayButton.dataset.calendarDate;
    renderTaskList();
    renderSleepDashboard();
    openCalendarSleepEditor(selectedDateKey);
});

sleepResult.addEventListener("submit", event => {
    if (event.target.id !== "calendar-sleep-form") return;
    event.preventDefault();
    const hours = Number(document.getElementById("calendar-sleep-hours").value);
    const minutes = Number(document.getElementById("calendar-sleep-minutes").value);
    const total = hours * 60 + minutes;
    const error = document.getElementById("calendar-sleep-error");
    if (!Number.isInteger(hours) || hours < 0 || hours > 24 || !Number.isInteger(minutes) || minutes < 0 || minutes > 59 || total > 1440) {
        error.textContent = "Enter a total from 0 to 24 hours.";
        return;
    }
    sleepOverrides[selectedDateKey] = total;
    saveSleepOverrides();
    renderLatestSleep();
    renderSleepDashboard();
    openCalendarSleepEditor(selectedDateKey);
    document.getElementById("calendar-sleep-error").textContent = "Saved.";
});


/* =================================
   CALENDAR SLEEP QUICK EDIT
================================= */

function openCalendarSleepEditor(dateKey) {
    const editor = document.getElementById("calendar-sleep-editor");
    if (!editor) return;
    const total = getDailySleep(dateKey);
    editor.hidden = false;
    document.getElementById("calendar-editor-date").textContent = new Date(`${dateKey}T12:00:00`).toLocaleDateString("en-US", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    document.getElementById("calendar-sleep-hours").value = Math.floor(total / 60);
    document.getElementById("calendar-sleep-minutes").value = total % 60;
    document.getElementById("calendar-sleep-error").textContent = "";
    const hasSleepValue = Object.prototype.hasOwnProperty.call(sleepOverrides, dateKey) || sleepHistory.some(record => record.date === dateKey);
    document.getElementById("calendar-edit-current-total").textContent = `Sleep: ${hasSleepValue ? formatDuration(total) : "not saved"}`;
    const activity = document.getElementById("calendar-day-activity");
    activity.replaceChildren();
    const tasksForDate = taskCatalog;
    if (!tasksForDate.length) {
        const empty = document.createElement("p");
        empty.className = "calendar-activity-empty";
        empty.textContent = "No checklist items were set up for this day.";
        activity.append(empty);
    } else {
        tasksForDate.forEach(task => {
            const item = document.createElement("div");
            const count = getTaskCompletions(dateKey, task.id);
            const limit = taskDailyLimit(task);
            item.className = `calendar-activity-item${count >= limit ? " completed" : count > 0 ? " in-progress" : ""}`;
            const emoji = document.createElement("span");
            emoji.textContent = task.emoji;
            emoji.setAttribute("aria-hidden", "true");
            const name = document.createElement("span");
            name.textContent = task.name;
            const countLabel = document.createElement("small");
            countLabel.className = "calendar-task-count";
            countLabel.textContent = limit > 1 ? `${count}/${limit}` : "";
            item.append(createTaskCheckSlots(task, dateKey, true), emoji, name, countLabel);
            activity.append(item);
        });
    }
    const resetButton = editor.querySelector("[data-calendar-reset]");
    resetButton.disabled = !Object.prototype.hasOwnProperty.call(sleepOverrides, dateKey);
    editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
}


/* =================================
   BACKUP AND RESTORE
================================= */

const backupStatus = document.getElementById("backup-status");
const backupFile = document.getElementById("backup-file");

function makeBackupSnapshot() {
    return {
        format: "daily-tracker-backup",
        version: 2,
        createdAt: new Date().toISOString(),
        tasks: taskCatalog,
        taskCompletions,
        sleepOverrides,
        sleepStart: localStorage.getItem("sleepStart") ? Number(localStorage.getItem("sleepStart")) : null,
        legacyFoodData: validateLegacyFoodData(readStoredJson("foodData", null)),
        sleepHistory
    };
}

function validateLegacyFoodData(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) || !isValidDateKey(value.date) ||
        !Number.isSafeInteger(value.eggs) || value.eggs < 0 ||
        !Number.isSafeInteger(value.bananas) || value.bananas < 0) return null;
    return { date: value.date, eggs: value.eggs, bananas: value.bananas };
}

function openRecoveryDatabase() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error("Automatic recovery is not available in this browser."));
            return;
        }
        const request = indexedDB.open("daily-tracker-recovery", 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains("recovery")) {
                request.result.createObjectStore("recovery", { keyPath: "key" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("Could not open local recovery storage."));
    });
}

function persistRecoverySnapshot() {
    return openRecoveryDatabase().then(db => new Promise((resolve, reject) => {
        const read = db.transaction("recovery", "readonly").objectStore("recovery").get("history");
        read.onerror = () => {
            db.close();
            reject(read.error || new Error("Could not read recovery history."));
        };
        read.onsuccess = () => {
            const previous = read.result && Array.isArray(read.result.snapshots) ? read.result.snapshots : [];
            const data = makeBackupSnapshot();
            delete data.createdAt;
            const signature = JSON.stringify(data);
            const snapshots = previous.slice();
            if (!snapshots.length || snapshots[0].signature !== signature) {
                snapshots.unshift({ signature, savedAt: Date.now(), data });
            }
            snapshots.length = Math.min(snapshots.length, 20);
            const write = db.transaction("recovery", "readwrite");
            write.objectStore("recovery").put({ key: "history", snapshots });
            write.oncomplete = () => {
                db.close();
                renderRecoveryOptions(snapshots);
                resolve();
            };
            write.onerror = () => { db.close(); reject(write.error || new Error("Could not save recovery copy.")); };
            write.onabort = () => { db.close(); reject(write.error || new Error("Recovery save was interrupted.")); };
        };
    }));
}

function scheduleRecoverySnapshot() {
    const details = document.getElementById("backup-details");
    const subtitle = details && details.querySelector(".backup-summary small");
    if (!window.indexedDB) {
        if (subtitle) subtitle.textContent = "Automatic recovery unavailable in this browser";
        return;
    }
    if (recoveryTimer) window.clearTimeout(recoveryTimer);
    recoveryTimer = window.setTimeout(() => {
        persistRecoverySnapshot().catch(error => {
            console.warn("Automatic recovery copy failed:", error);
            backupStatus.textContent = "Automatic recovery is unavailable here. Use Download portable backup to keep a separate copy.";
            if (subtitle) subtitle.textContent = "Automatic recovery unavailable";
            if (details) details.open = true;
        });
    }, 500);
}

function renderRecoveryOptions(snapshots) {
    const select = document.getElementById("recovery-select");
    const restoreButton = document.getElementById("backup-restore-local");
    if (!select || !restoreButton) return;
    select.replaceChildren();
    const prior = snapshots.slice(1);
    if (!prior.length) {
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "No previous autosaves yet";
        select.append(option);
        restoreButton.disabled = true;
        return;
    }
    prior.forEach(snapshot => {
        const option = document.createElement("option");
        option.value = String(snapshot.savedAt);
        option.textContent = new Date(snapshot.savedAt).toLocaleString();
        select.append(option);
    });
    restoreButton.disabled = false;
}

function downloadBackup(silent = false) {
    const blob = new Blob([JSON.stringify(makeBackupSnapshot(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `daily-tracker-backup-${getDateKey(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (!silent) backupStatus.textContent = "Portable backup downloaded. Keep the JSON file private.";
}

function isValidDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function validateBackup(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        data.format !== "daily-tracker-backup" || ![1, 2].includes(data.version)) {
        throw new Error("This file is not a supported Daily Tracker backup.");
    }
    if (!Array.isArray(data.sleepHistory) || data.sleepHistory.length > 20000) {
        throw new Error("The backup has invalid or too many sleep records.");
    }

    const importedSleep = data.sleepHistory.map(record => {
        if (!record || typeof record !== "object" || Array.isArray(record) ||
            !isValidDateKey(record.date) ||
            !Number.isSafeInteger(record.sleepTime) || !Number.isSafeInteger(record.wakeTime) ||
            record.wakeTime <= record.sleepTime ||
            !Number.isSafeInteger(record.durationMinutes) || record.durationMinutes < 1 || record.durationMinutes > 2880 ||
            (record.durationRule && record.durationRule !== SLEEP_DURATION_RULE)) {
            throw new Error("The backup contains an invalid sleep session.");
        }
        let durationMinutes = record.durationMinutes;
        if (record.durationRule !== SLEEP_DURATION_RULE) durationMinutes += record.id ? -10 : 5;
        const expectedDuration = Math.floor((record.wakeTime - record.sleepTime) / 60000) - 10;
        if (durationMinutes < 1 || durationMinutes !== expectedDuration) {
            throw new Error("A sleep session has inconsistent times or duration.");
        }
        return {
            id: createSleepId(), date: record.date, sleepTime: record.sleepTime,
            wakeTime: record.wakeTime, durationMinutes, durationRule: SLEEP_DURATION_RULE
        };
    });
    const intervals = importedSleep.slice().sort((a, b) => a.sleepTime - b.sleepTime);
    for (let index = 1; index < intervals.length; index++) {
        if (intervals[index].sleepTime < intervals[index - 1].wakeTime) {
            throw new Error("The backup contains overlapping sleep sessions.");
        }
    }

    const importedTasks = data.version === 1
        ? defaultTasks.map(task => ({ id: createTaskId(), ...task, createdDate: today }))
        : data.tasks;
    if (!Array.isArray(importedTasks) || importedTasks.length > 50) {
        throw new Error("The backup has an invalid checklist.");
    }
    const taskIdMap = new Map();
    const taskCompletionLimits = new Map();
    const tasks = [];
    const importedEmojiSet = new Set();
    importedTasks.forEach(task => {
        if (!task || typeof task.name !== "string") throw new Error("The backup contains an invalid task.");
        const name = task.name.trim().slice(0, 48);
        if (!name || tasks.some(item => item.name.toLowerCase() === name.toLowerCase())) return;
        const id = createTaskId();
        if (typeof task.id === "string") taskIdMap.set(task.id, id);
        const createdDate = isValidDateKey(task.createdDate) ? task.createdDate : today;
        let emoji = typeof task.emoji === "string" && task.emoji.trim() ? task.emoji.trim().slice(0, 8) : "";
        if (!emoji || importedEmojiSet.has(emoji)) emoji = chooseUniqueTaskEmoji(name, importedEmojiSet);
        importedEmojiSet.add(emoji);
        const frequencyTarget = Number.isSafeInteger(task.frequencyTarget) && task.frequencyTarget >= 1 && task.frequencyTarget <= 10 ? task.frequencyTarget : 1;
        const frequencyPeriod = ["day", "week", "month"].includes(task.frequencyPeriod) ? task.frequencyPeriod : "day";
        const importedTask = { id, name, emoji, createdDate, frequencyTarget, frequencyPeriod };
        tasks.push(importedTask);
        taskCompletionLimits.set(id, taskDailyLimit(importedTask));
    });

    const completions = {};
    if (data.version === 2) {
        if (!data.taskCompletions || typeof data.taskCompletions !== "object" || Array.isArray(data.taskCompletions)) {
            throw new Error("The backup has invalid checklist history.");
        }
        Object.entries(data.taskCompletions).forEach(([date, values]) => {
            if (!isValidDateKey(date) || !values || typeof values !== "object" || Array.isArray(values)) {
                throw new Error("The backup contains invalid checklist history.");
            }
            completions[date] = {};
            Object.entries(values).forEach(([oldId, checked]) => {
                const newId = taskIdMap.get(oldId);
                const count = typeof checked === "boolean" ? (checked ? 1 : 0) : checked;
                if (newId && Number.isSafeInteger(count) && count >= 0 && count <= 20) {
                    completions[date][newId] = Math.min(count, taskCompletionLimits.get(newId) || 1);
                }
            });
        });
    }

    const overrides = {};
    if (data.version === 2) {
        if (!data.sleepOverrides || typeof data.sleepOverrides !== "object" || Array.isArray(data.sleepOverrides)) {
            throw new Error("The backup has invalid sleep totals.");
        }
        Object.entries(data.sleepOverrides).forEach(([date, minutes]) => {
            if (!isValidDateKey(date) || !Number.isSafeInteger(minutes) || minutes < 0 || minutes > 1440) {
                throw new Error("The backup contains an invalid sleep total.");
            }
            overrides[date] = minutes;
        });
    }
    let importedSleepStart = null;
    if (data.version === 2 && data.sleepStart !== null && data.sleepStart !== undefined) {
        if (!Number.isSafeInteger(data.sleepStart) || data.sleepStart <= 0 || data.sleepStart > Date.now()) {
            throw new Error("The backup has an invalid active sleep session.");
        }
        importedSleepStart = data.sleepStart;
    }
    const legacyFoodData = validateLegacyFoodData(data.version === 1 ? data.foodData : data.legacyFoodData);
    return { tasks, taskCompletions: completions, sleepOverrides: overrides, sleepStart: importedSleepStart, legacyFoodData, sleepHistory: importedSleep };
}

function applyRestoredData(restored) {
    const keys = ["taskCatalog", "taskCompletions", "sleepOverrides", "sleepHistory", "sleepStart", "foodData"];
    const previous = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
    try {
        localStorage.setItem("taskCatalog", JSON.stringify(restored.tasks));
        localStorage.setItem("taskCompletions", JSON.stringify(restored.taskCompletions));
        localStorage.setItem("sleepOverrides", JSON.stringify(restored.sleepOverrides));
        localStorage.setItem("sleepHistory", JSON.stringify(restored.sleepHistory));
        if (restored.sleepStart === null) localStorage.removeItem("sleepStart");
        else localStorage.setItem("sleepStart", String(restored.sleepStart));
        if (restored.legacyFoodData === null) localStorage.removeItem("foodData");
        else localStorage.setItem("foodData", JSON.stringify(restored.legacyFoodData));
    } catch (error) {
        keys.forEach(key => {
            try {
                if (previous[key] === null) localStorage.removeItem(key);
                else localStorage.setItem(key, previous[key]);
            } catch (restoreError) {
                console.error(`Could not roll back local ${key} after restore failure.`, restoreError);
            }
        });
        throw new Error("The device could not save this backup. Existing data was kept where storage allowed.");
    }
    taskCatalog = restored.tasks;
    taskCompletions = restored.taskCompletions;
    sleepOverrides = restored.sleepOverrides;
    sleepHistory = restored.sleepHistory;
    sleepStart = restored.sleepStart === null ? null : String(restored.sleepStart);
    selectedDateKey = today;
    dashboardMonthOffset = 0;
    displaySleepStatus();
    renderTaskList();
    renderTaskStatistics();
    renderLatestSleep();
    renderSleepDashboard();
    scheduleRecoverySnapshot();
}

document.getElementById("backup-export").addEventListener("click", () => {
    try { downloadBackup(); }
    catch (error) { backupStatus.textContent = `Could not download backup: ${error.message}`; }
});

document.getElementById("backup-import").addEventListener("click", () => {
    backupStatus.textContent = "";
    backupFile.click();
});

backupFile.addEventListener("change", async () => {
    const file = backupFile.files && backupFile.files[0];
    if (!file) return;
    try {
        if (file.size > 5 * 1024 * 1024) throw new Error("Backup files must be smaller than 5 MB.");
        const restored = validateBackup(JSON.parse(await file.text()));
        if (!window.confirm(`Restore ${restored.sleepHistory.length} sleep sessions and ${restored.tasks.length} checklist items? Current data will be replaced.`)) {
            backupStatus.textContent = "Restore cancelled. Current data is unchanged.";
            return;
        }
        applyRestoredData(restored);
        backupStatus.textContent = "Portable backup restored.";
    } catch (error) {
        backupStatus.textContent = `Restore failed: ${error.message}`;
    } finally {
        backupFile.value = "";
    }
});

document.getElementById("backup-restore-local").addEventListener("click", async () => {
    try {
        const selectedSavedAt = Number(document.getElementById("recovery-select").value);
        if (!Number.isFinite(selectedSavedAt) || selectedSavedAt <= 0) throw new Error("Choose an autosave first.");
        const db = await openRecoveryDatabase();
        const history = await new Promise((resolve, reject) => {
            const request = db.transaction("recovery", "readonly").objectStore("recovery").get("history");
            request.onsuccess = () => resolve(request.result ? request.result.snapshots : []);
            request.onerror = () => reject(request.error || new Error("Could not read automatic recovery."));
        });
        db.close();
        const snapshot = history.find(item => item.savedAt === selectedSavedAt);
        if (!snapshot || !snapshot.data) throw new Error("No previous autosave is available yet.");
        const restored = validateBackup(snapshot.data);
        const savedWhen = new Date(snapshot.savedAt).toLocaleString();
        if (!window.confirm(`Restore the autosave from ${savedWhen}? Current checklist and sleep data will be replaced.`)) return;
        applyRestoredData(restored);
        backupStatus.textContent = `Previous autosave restored (${savedWhen}).`;
    } catch (error) {
        backupStatus.textContent = `Could not restore autosave: ${error.message}`;
    }
});


/* =================================
   INITIAL DISPLAY
================================= */

displaySleepStatus();

saveTaskCatalog();
saveTaskCompletions();
saveSleepOverrides();
renderTaskList();
renderTaskStatistics();
renderLatestSleep();

renderSleepDashboard();
scheduleRecoverySnapshot();
