"""
anomaly_detector.py

Statistical anomaly detection for payroll records.
Method: percentage deviation from each employee's historical average gross_pay
(last 3 months, minimum 2 required), flags both spikes and drops beyond ±25%.

Run manually: python3 ml/anomaly_detector.py
Safe to re-run: skips payroll_ids that already have an AnomalyFlag.
"""

import os
import mysql.connector
from dotenv import load_dotenv

# --- Config ---
load_dotenv()  # reads payroll-backend/.env

DEVIATION_THRESHOLD_PERCENT = 25
HISTORY_MONTHS = 3
MIN_HISTORY_REQUIRED = 2

def get_connection():
    return mysql.connector.connect(
        host=os.getenv("DB_HOST"),
        port=os.getenv("DB_PORT"),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        database=os.getenv("DB_NAME")
    )

def get_all_employee_ids(cursor):
    cursor.execute("""
        SELECT e.employee_id 
        FROM Employee e
        WHERE NOT EXISTS (
            SELECT 1 FROM User u WHERE u.employee_id = e.employee_id AND u.role = 'admin_manager'
        )
    """)
    return [row[0] for row in cursor.fetchall()]

def get_payroll_history(cursor, employee_id):
    """
    Returns all payroll rows for this employee, ordered by year/month DESC
    (most recent first), excluding payrolls with a rejected anomaly flag.
    Each row: (payroll_id, year, month, gross_pay)
    """
    cursor.execute("""
        SELECT p.payroll_id, p.year, p.month, p.gross_pay
        FROM Payroll p
        LEFT JOIN AnomalyFlag af ON p.payroll_id = af.payroll_id
        WHERE p.employee_id = %s
          AND (af.status IS NULL OR af.status != 'rejected')
        ORDER BY p.year DESC, p.month DESC
    """, (employee_id,))
    return cursor.fetchall()

def flag_already_exists(cursor, payroll_id):
    cursor.execute("SELECT flag_id FROM AnomalyFlag WHERE payroll_id = %s", (payroll_id,))
    return cursor.fetchone() is not None

def insert_anomaly_flag(cursor, payroll_id, deviation_percent):
    cursor.execute("""
        INSERT INTO AnomalyFlag (payroll_id, deviation_percent, status)
        VALUES (%s, %s, 'pending')
    """, (payroll_id, round(deviation_percent, 2)))

def hold_payment(cursor, payroll_id):
    cursor.execute("UPDATE Payroll SET payment_status = 'held' WHERE payroll_id = %s", (payroll_id,))

def process_employee(cursor, employee_id):
    history = get_payroll_history(cursor, employee_id)

    if len(history) < MIN_HISTORY_REQUIRED + 1:
        # Not enough data at all (need current + at least MIN_HISTORY_REQUIRED prior months)
        print(f"  Employee {employee_id}: insufficient history ({len(history)} records), skipping.")
        return

    # Most recent payroll = the one we're evaluating
    current = history[0]
    current_payroll_id, current_year, current_month, current_gross = current

    # Prior months = next HISTORY_MONTHS records after the current one
    prior_records = history[1:1 + HISTORY_MONTHS]

    if len(prior_records) < MIN_HISTORY_REQUIRED:
        print(f"  Employee {employee_id}: only {len(prior_records)} prior months, need at least {MIN_HISTORY_REQUIRED}, skipping.")
        return

    prior_gross_values = [float(row[3]) for row in prior_records]
    historical_avg = sum(prior_gross_values) / len(prior_gross_values)

    if historical_avg == 0:
        print(f"  Employee {employee_id}: historical average is 0, skipping (avoid division by zero).")
        return

    deviation_percent = ((float(current_gross) - historical_avg) / historical_avg) * 100

    print(f"  Employee {employee_id}: current={current_gross}, historical_avg={historical_avg:.2f}, deviation={deviation_percent:.2f}%")

    if abs(deviation_percent) >= DEVIATION_THRESHOLD_PERCENT:
        if flag_already_exists(cursor, current_payroll_id):
            print(f"    -> Anomaly detected but payroll_id {current_payroll_id} already flagged, skipping insert.")
        else:
            insert_anomaly_flag(cursor, current_payroll_id, deviation_percent)
            hold_payment(cursor, current_payroll_id)
            direction = "spike" if deviation_percent > 0 else "drop"
            print(f"    -> ANOMALY FLAGGED ({direction}): payroll_id={current_payroll_id}, deviation={deviation_percent:.2f}%")
            print(f"    -> Payment HELD for payroll_id={current_payroll_id} pending Admin review.")
    else:
        print(f"    -> Within normal range, no flag needed.")

def main():
    conn = get_connection()
    cursor = conn.cursor()

    print("=== Payroll Anomaly Detection ===")
    print(f"Threshold: ±{DEVIATION_THRESHOLD_PERCENT}%, History window: last {HISTORY_MONTHS} months, min required: {MIN_HISTORY_REQUIRED}\n")

    employee_ids = get_all_employee_ids(cursor)
    print(f"Processing {len(employee_ids)} employees...\n")

    for employee_id in employee_ids:
        process_employee(cursor, employee_id)

    conn.commit()
    cursor.close()
    conn.close()
    print("\n=== Done ===")

if __name__ == "__main__":
    main()