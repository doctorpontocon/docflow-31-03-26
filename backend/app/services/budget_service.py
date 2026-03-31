from typing import List
from sqlalchemy.orm import Session
from ..models.models import Budget, BudgetStatus
from datetime import datetime
import math

def calculate_probability(budget: Budget) -> int:
    score = 50  # Base score

    # Value factor
    if budget.total_amount > 20000:
        score -= 10
    elif budget.total_amount < 5000:
        score += 10

    # Time factor — only if already persisted (created_at is set)
    if budget.created_at:
        days_open = (datetime.utcnow() - budget.created_at).days
        if days_open > 5:
            score -= (days_open - 5) * 2

    # Status factor
    if budget.status == BudgetStatus.NEGOTIATING:
        score += 10
    elif budget.status == BudgetStatus.SENT:
        score += 5
    elif budget.status == BudgetStatus.WAITING:
        score -= 5

    return max(0, min(100, score))


def update_budget_totals(budget: Budget) -> float:
    total = (budget.hospital_material or 0) + \
            (budget.anesthetist or 0) + \
            (budget.surgical_team or 0) + \
            (budget.other_costs or 0)
    budget.total_amount = total
    return total
