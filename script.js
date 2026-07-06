// Data & State
let expenses = JSON.parse(localStorage.getItem('expenses')) || [];
let monthlyBudget = parseFloat(localStorage.getItem('monthlyBudget')) || 0;
let editId = null;
let chartInstance = null;

// DOM Elements
const form = document.getElementById('expense-form');
const list = document.getElementById('expense-list');
const totalSpentEl = document.getElementById('display-expenses');
const balanceEl = document.getElementById('display-balance');
const budgetEl = document.getElementById('display-budget');
const progressBar = document.getElementById('progress-bar');
const budgetPercentEl = document.getElementById('budget-percentage');
const budgetAlert = document.getElementById('budget-alert');

// Modal Elements
const modal = document.getElementById('modal-overlay');
const budgetInput = document.getElementById('budget-input');
const editBudgetBtn = document.getElementById('edit-budget-btn');
const closeModalBtn = document.getElementById('close-modal');
const saveBudgetBtn = document.getElementById('save-budget');

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    // 1. Clean up data older than 6 months
    cleanupOldData();
    
    // 2. Set today's date
    document.getElementById('expense-date').valueAsDate = new Date();
    
    // 3. Render UI
    updateUI();
});

// --- Feature: 6 Month Rolling Window ---
function cleanupOldData() {
    const now = new Date();
    // Calculate the cutoff date: 1st day of the month, 5 months ago
    // (Current Month + 5 previous months = 6 months total)
    // Example: If Now = Feb 2024, Cutoff = Sept 1, 2023
    const cutoffDate = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    
    const initialCount = expenses.length;
    
    // Filter out expenses strictly before the cutoff date
    expenses = expenses.filter(item => {
        const itemDate = new Date(item.date);
        return itemDate >= cutoffDate;
    });

    // If items were removed, update localStorage
    if (expenses.length !== initialCount) {
        localStorage.setItem('expenses', JSON.stringify(expenses));
        console.log(`Cleanup Complete: Removed ${initialCount - expenses.length} old records.`);
    }
}

// --- Budget Logic ---
editBudgetBtn.addEventListener('click', () => {
    budgetInput.value = monthlyBudget;
    modal.classList.remove('hidden');
});

closeModalBtn.addEventListener('click', () => {
    modal.classList.add('hidden');
});

saveBudgetBtn.addEventListener('click', () => {
    const val = parseFloat(budgetInput.value);
    if(val > 0) {
        monthlyBudget = val;
        localStorage.setItem('monthlyBudget', monthlyBudget);
        modal.classList.add('hidden');
        updateUI();
    }
});

// --- Expense Logic ---
form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('expense-name').value;
    const amount = parseFloat(document.getElementById('expense-amount').value);
    const date = document.getElementById('expense-date').value;
    const category = document.querySelector('input[name="category"]:checked').value;

    if (editId) {
        const index = expenses.findIndex(x => x.id === editId);
        expenses[index] = { id: editId, name, amount, date, category };
        editId = null;
        document.getElementById('submit-btn').textContent = "ADD EXPENSE";
        document.getElementById('cancel-edit').classList.add('hidden');
    } else {
        expenses.push({ id: Date.now(), name, amount, date, category });
    }

    localStorage.setItem('expenses', JSON.stringify(expenses));
    form.reset();
    document.getElementById('expense-date').valueAsDate = new Date();
    updateUI();
});

window.deleteExpense = (id) => {
    if(confirm("Remove this entry?")) {
        expenses = expenses.filter(e => e.id !== id);
        localStorage.setItem('expenses', JSON.stringify(expenses));
        updateUI();
    }
}

window.editExpense = (id) => {
    const item = expenses.find(e => e.id === id);
    document.getElementById('expense-name').value = item.name;
    document.getElementById('expense-amount').value = item.amount;
    document.getElementById('expense-date').value = item.date;
    document.querySelector(`input[value="${item.category}"]`).checked = true;
    
    editId = id;
    document.getElementById('submit-btn').textContent = "UPDATE";
    document.getElementById('cancel-edit').classList.remove('hidden');
    window.scrollTo({top: 0, behavior: 'smooth'});
}

document.getElementById('cancel-edit').addEventListener('click', () => {
    editId = null;
    form.reset();
    document.getElementById('submit-btn').textContent = "ADD EXPENSE";
    document.getElementById('cancel-edit').classList.add('hidden');
});

// --- UI Updates ---
function formatINR(num) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency', currency: 'INR', maximumFractionDigits: 0
    }).format(num);
}

function updateUI() {
    // 1. Calculations
    const totalSpent = expenses.reduce((sum, item) => sum + item.amount, 0);
    const remaining = monthlyBudget - totalSpent;
    const percentage = monthlyBudget > 0 ? (totalSpent / monthlyBudget) * 100 : 0;

    // 2. DOM Updates
    budgetEl.textContent = formatINR(monthlyBudget);
    totalSpentEl.textContent = formatINR(totalSpent);
    balanceEl.textContent = formatINR(remaining);
    
    // Progress Bar Styling
    progressBar.style.width = `${Math.min(percentage, 100)}%`;
    budgetPercentEl.textContent = `${percentage.toFixed(1)}%`;
    
    if(percentage >= 100) {
        progressBar.style.background = "#ff6b6b"; // Red
        budgetAlert.classList.remove('hidden');
    } else if (percentage >= 80) {
        progressBar.style.background = "#feca57"; // Orange
        budgetAlert.classList.add('hidden');
    } else {
        progressBar.style.background = "#00d2d3"; // Cyan
        budgetAlert.classList.add('hidden');
    }

    renderList();
    renderChart();
}

function renderList() {
    list.innerHTML = "";
    if(expenses.length === 0) {
        document.getElementById('empty-state').classList.remove('hidden');
        return;
    }
    document.getElementById('empty-state').classList.add('hidden');

    // Sort Newest First
    expenses.sort((a,b) => new Date(b.date) - new Date(a.date)).forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="color:#a0a0b0; font-size:0.85rem">${item.date}</td>
            <td style="font-weight:600">${item.name}</td>
            <td><span class="badge">${item.category}</span></td>
            <td style="color:var(--text-primary)">${formatINR(item.amount)}</td>
            <td>
                <button onclick="editExpense(${item.id})" class="action-btn"><i class="fas fa-pen"></i></button>
                <button onclick="deleteExpense(${item.id})" class="action-btn delete-btn"><i class="fas fa-trash"></i></button>
            </td>
        `;
        list.appendChild(tr);
    });
}

// --- Charts ---
function renderChart() {
    const ctx = document.getElementById('expenseChart').getContext('2d');
    
    // Group Data
    const categories = {};
    expenses.forEach(e => { categories[e.category] = (categories[e.category] || 0) + e.amount });
    
    if(chartInstance) chartInstance.destroy();

    // Chart Global Colors (White Text for Dark Mode)
    Chart.defaults.color = '#ffffff';
    Chart.defaults.borderColor = 'rgba(255,255,255,0.1)';

    chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(categories),
            datasets: [{
                data: Object.values(categories),
                backgroundColor: [
                    '#00d2d3', '#54a0ff', '#5f27cd', 
                    '#ff9ff3', '#ff6b6b', '#feca57'
                ],
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'right', labels: { usePointStyle: true, padding: 20 } }
            },
            cutout: '70%'
        }
    });
}

// --- Export Functions ---

window.exportCSV = () => {
    if (expenses.length === 0) { alert("No data to export!"); return; }
    let csv = "Date,Item,Category,Amount\n";
    expenses.forEach(e => csv += `${e.date},${e.name},${e.category},${e.amount}\n`);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'expenses.csv';
    a.click();
};

window.exportPDF = () => {
    if (expenses.length === 0) { alert("No data to export!"); return; }
    
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(18);
    doc.text("Expense Report", 14, 22);
    doc.setFontSize(11);
    doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 30);

    // Table Data
    const tableColumn = ["Date", "Item", "Category", "Amount"];
    const tableRows = [];

    expenses.forEach(expense => {
        const expenseData = [
            expense.date,
            expense.name,
            expense.category,
            expense.amount.toFixed(2)
        ];
        tableRows.push(expenseData);
    });

    // Generate Table
    doc.autoTable({
        head: [tableColumn],
        body: tableRows,
        startY: 40,
        theme: 'grid',
        styles: { fontSize: 10 },
        headStyles: { fillColor: [142, 68, 173] } // Matches purple accent
    });

    doc.save("expenses.pdf");
};