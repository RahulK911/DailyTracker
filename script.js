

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


/* =================================
   FOOD TRACKER
================================= */

const today = getDateKey(new Date());

document.getElementById("today-date").textContent =
    new Date().toLocaleDateString("en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

let foodData = JSON.parse(
    localStorage.getItem("foodData")
) || {};

if (foodData.date !== today) {

    foodData = {
        date: today,
        eggs: 0,
        bananas: 0
    };
}

function saveFoodData() {

    localStorage.setItem(
        "foodData",
        JSON.stringify(foodData)
    );
}

function updateFoodDisplay() {

    document.getElementById("egg-count").textContent =
        foodData.eggs;

    document.getElementById("banana-count").textContent =
        foodData.bananas;
}


// Add egg

document.getElementById("add-egg").addEventListener(
    "click",
    () => {

        foodData.eggs++;

        saveFoodData();
        updateFoodDisplay();
    }
);


// Remove egg

document.getElementById("remove-egg").addEventListener(
    "click",
    () => {

        if (foodData.eggs > 0) {

            foodData.eggs--;

            saveFoodData();
            updateFoodDisplay();
        }
    }
);


// Add banana

document.getElementById("add-banana").addEventListener(
    "click",
    () => {

        foodData.bananas++;

        saveFoodData();
        updateFoodDisplay();
    }
);


// Remove banana

document.getElementById("remove-banana").addEventListener(
    "click",
    () => {

        if (foodData.bananas > 0) {

            foodData.bananas--;

            saveFoodData();
            updateFoodDisplay();
        }
    }
);

updateFoodDisplay();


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


// Load complete sleep history

let sleepHistory = JSON.parse(
    localStorage.getItem("sleepHistory")
) || [];


// Save sleep history

function saveSleepHistory() {

    localStorage.setItem(
        "sleepHistory",
        JSON.stringify(sleepHistory)
    );
}


// Display sleep button status

function displaySleepStatus() {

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


            // Deduct 15 minutes

            const adjustedDuration =
                actualDuration - (15 * 60 * 1000);


            // Convert to minutes

            const durationMinutes = Math.floor(
                adjustedDuration / 60000
            );


            // Create sleep record

            const record = {

                date: getDateKey(
                    new Date(wakeTime)
                ),

                sleepTime: Number(sleepStart),

                wakeTime: wakeTime,

                durationMinutes: durationMinutes
            };


            // Save record

            sleepHistory.push(record);

            saveSleepHistory();


            sleepStatus.textContent =
                "Sleep successfully recorded!";

        } else {

            sleepStatus.textContent =
                "Sleep session ignored (1 hour or less).";
        }


        // End sleep session

        localStorage.removeItem("sleepStart");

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

    const averageMinutes =
        totalMinutes / records.length;

    // Keep fractional seconds instead of rounding
    const totalSeconds = averageMinutes * 60;

    const hours = Math.floor(totalSeconds / 3600);

    const minutes = Math.floor(
        (totalSeconds % 3600) / 60
    );

    const seconds = totalSeconds % 60;

    let result = `${hours}h ${minutes}m`;

    if (seconds > 0.001) {

        result += ` ${Number(seconds.toFixed(2))}s`;
    }

    return result;
}


/* =================================
   LATEST SLEEP DETAILS
================================= */

function renderLatestSleep() {

    if (sleepHistory.length === 0) {

        latestSleepDetails.innerHTML = `
            <p>No sleep records yet.</p>
        `;

        return;
    }


    // Get latest completed sleep session

    const latestSleep =
        sleepHistory[sleepHistory.length - 1];


    latestSleepDetails.innerHTML = `

        <div class="latest-sleep-card">

            <h3>Latest Sleep</h3>

            <div class="sleep-detail">

                <span>Sleep Duration</span>

                <strong>
                    ${formatDuration(
                        latestSleep.durationMinutes
                    )}
                </strong>

            </div>


            <div class="sleep-detail">

                <span>Sleep Time</span>

                <strong>
                    ${formatTime(
                        latestSleep.sleepTime
                    )}
                </strong>

            </div>


            <div class="sleep-detail">

                <span>Wake-up Time</span>

                <strong>
                    ${formatTime(
                        latestSleep.wakeTime
                    )}
                </strong>

            </div>

        </div>
    `;
}


/* =================================
   WEEKLY AND MONTHLY STATISTICS
================================= */

function renderSleepDashboard() {

    const now = new Date();

    const year = now.getFullYear();

    const month = now.getMonth();


    // Group sessions by day

    const dailyRecords =
        getDailySleepRecords(sleepHistory);


    // WEEKLY RECORDS - LAST 7 DAYS

    const weeklyRecords = [];

    for (let i = 6; i >= 0; i--) {

        const date = new Date(
            year,
            month,
            now.getDate() - i
        );

        const key = getDateKey(date);

        if (dailyRecords[key] !== undefined) {

            weeklyRecords.push({
                date: key,
                durationMinutes: dailyRecords[key]
            });
        }
    }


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


    let calendarHTML = `

        <h3 class="calendar-title">

            ${now.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric"
            })}

        </h3>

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


        let displayValue = "–";

        let colourClass = "";


        // Only if sleep record exists

        if (dailyMinutes !== undefined) {


            // Round DOWN to nearest 30 minutes
            // Calendar display only

            const roundedMinutes =
                Math.floor(dailyMinutes / 30) * 30;


            displayValue =
                (roundedMinutes / 60).toFixed(1) + "h";


            // Colour based on exact adjusted duration

            if (dailyMinutes < 420) {

                colourClass = "sleep-red";

            } else if (dailyMinutes > 420) {

                colourClass = "sleep-green";

            } else {

                colourClass = "sleep-grey";
            }
        }


        calendarHTML += `

            <div class="calendar-day ${colourClass}">

                <span>${day}</span>

                <strong>${displayValue}</strong>

            </div>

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
                Above 7h
            </div>

            <div class="legend-item">
                <span class="legend-dot grey-dot"></span>
                Exactly 7h
            </div>

        </div>

    `;


    /* =================================
       DISPLAY DASHBOARD
    ================================= */

    sleepResult.innerHTML = `

        <div class="sleep-statistics">


            <div class="sleep-stat-card">

                <h3>Weekly Average</h3>

                <p>${weeklyAverage}</p>

            </div>


            <div class="sleep-stat-card">

                <h3>Monthly Average</h3>

                <p>${monthlyAverage}</p>

            </div>


            <div class="sleep-stat-card below-seven">

                <h3>Days Below 7 Hours</h3>

                <p>${belowSevenHours}</p>

            </div>


        </div>


        ${calendarHTML}

    `;
}


/* =================================
   INITIAL DISPLAY
================================= */

displaySleepStatus();

renderLatestSleep();

renderSleepDashboard();
