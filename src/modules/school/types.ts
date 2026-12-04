export interface SchoolSetting {
  id: string;
  business_id: string;
  logo_url?: string | null;
  name?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  currency: string;
  invoice_prefix: string;
  receipt_prefix: string;
  terms?: string | null;
  slogan?: string | null;
  whatsapp?: string | null;
  nif?: string | null;
  receipt_header?: string | null;
  receipt_footer?: string | null;
  low_stock_threshold?: number | null;
  weeks_per_month?: number | null;
  created_at: string;
  updated_at: string;
}

export interface SchoolAcademicYear {
  id: string;
  business_id: string;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
  active: boolean;
  created_at: string;
}

export interface SchoolClass {
  id: string;
  business_id: string;
  code?: string | null;
  name: string;
  cycle?: string | null;
  level?: string | null;
  level_order?: number | null;
  section?: string | null;
  max_students?: number | null;
  active?: boolean;
  created_at: string;
}

export interface SchoolFeeCategory {
  id: string;
  business_id: string;
  name: string;
  description?: string | null;
  fee_type?: 'tuition' | 'enrollment' | 'other';
  is_mandatory: boolean;
  created_at: string;
}

export interface SchoolFee {
  id: string;
  business_id: string;
  class_id: string;
  academic_year_id: string;
  category_id: string;
  amount: number;
  created_at: string;
  
  // Relations
  category?: SchoolFeeCategory;
}

export interface SchoolPaymentTemplate {
  id: string;
  business_id: string;
  class_id: string;
  academic_year_id: string;
  name: string;
  total_amount: number;
  created_at: string;
}

export interface SchoolPaymentTemplateInstallment {
  id: string;
  template_id: string;
  title: string;
  percentage_or_amount: number;
  is_percentage: boolean;
  due_date?: string | null;
  created_at: string;
}

export interface SchoolParent {
  id: string;
  business_id: string;
  user_id?: string | null;
  first_name: string;
  last_name: string;
  phone?: string | null;
  email?: string | null;
  profession?: string | null;
  address?: string | null;
  created_at: string;
}

export interface SchoolStudent {
  id: string;
  business_id: string;
  branch_id?: string | null;
  matricule?: string | null;
  first_name: string;
  last_name: string;
  gender?: string | null;
  dob?: string | null;
  birth_department?: string | null;
  birth_commune?: string | null;
  birth_place?: string | null;
  is_handicapped?: boolean;
  handicap_type?: string | null;
  shift?: string | null;
  education_level?: string | null;
  class_level?: string | null;
  address_department?: string | null;
  address_commune?: string | null;
  address_section?: string | null;
  address_neighborhood?: string | null;
  mother_info?: any;
  father_info?: any;
  responsible_person_info?: any;
  address?: string | null;
  phone?: string | null;
  photo_url?: string | null;
  scholarship_type?: 'none' | 'half' | 'full';
  scholarship_percentage?: number;
  scholarship_note?: string | null;
  status: 'active' | 'inactive' | 'graduated' | 'transferred';
  created_at: string;
}

export interface SchoolStudentParent {
  student_id: string;
  parent_id: string;
  relationship?: string | null;
  is_primary: boolean;
  
  // Relations
  parent?: SchoolParent;
}

export interface SchoolEnrollment {
  id: string;
  business_id: string;
  branch_id?: string | null;
  student_id: string;
  class_id: string;
  academic_year_id: string;
  enrollment_date?: string | null;
  status: 'registered' | 'active' | 'withdrawn';
  created_at: string;
  
  // Relations
  school_class?: SchoolClass;
  academic_year?: SchoolAcademicYear;
}

export interface SchoolTeacher {
  id: string;
  business_id: string;
  branch_id?: string | null;
  user_id?: string | null;
  first_name: string;
  last_name: string;
  phone?: string | null;
  email?: string | null;
  job_title?: string | null;  // Professeur, Secrétaire, Informaticien, etc.
  subjects?: string[] | null; // uniquement pour les enseignants
  salary: number;
  hire_date?: string | null;
  photo_url?: string | null;
  active: boolean;
  created_at: string;
}

export interface SchoolPayroll {
  id: string;
  business_id: string;
  branch_id?: string | null;
  month: number;  // 1-12
  year: number;
  teacher_id: string;
  gross_salary: number;
  absence_days: number;
  deduction: number;
  net_salary: number;
  status: 'pending' | 'paid';
  paid_at?: string | null;
  pay_method?: string | null;
  expense_id?: string | null;
  created_at: string;

  // Relations
  teacher?: SchoolTeacher;
}

export interface SchoolInvoice {
  id: string;
  business_id: string;
  branch_id?: string | null;
  student_id: string;
  academic_year_id: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  balance: number;
  status: 'draft' | 'pending' | 'partial' | 'paid' | 'overdue';
  issue_date?: string | null;
  due_date?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  
  // Relations
  student?: SchoolStudent;
  academic_year?: SchoolAcademicYear;
}

export interface SchoolInvoiceItem {
  id: string;
  invoice_id: string;
  fee_id?: string | null;
  description: string;
  amount: number;
  business_id: string;
  
  // Relations
  fee?: SchoolFee;
}

export interface SchoolPaymentPlan {
  id: string;
  invoice_id: string;
  business_id: string;
  title: string;
  amount_due: number;
  amount_paid: number;
  balance: number;
  due_date?: string | null;
  status: 'pending' | 'partial' | 'paid' | 'overdue';
  created_at: string;
  updated_at: string;
}

export interface SchoolPayment {
  id: string;
  business_id: string;
  branch_id?: string | null;
  invoice_id: string;
  payment_plan_id?: string | null;
  receipt_number: string;
  amount: number;
  payment_method: 'Cash' | 'MonCash' | 'NatCash' | 'Virement' | 'Chèque' | 'Carte bancaire' | 'Autre';
  payment_date: string;
  motif?: string | null;
  reference?: string | null;
  created_by?: string | null;
  created_at: string;
  
  // Relations
  invoice?: SchoolInvoice;
  payment_plan?: SchoolPaymentPlan;
}

export interface SchoolExpense {
  id: string;
  business_id: string;
  branch_id?: string | null;
  category: string;
  amount: number;
  expense_date?: string | null;
  description?: string | null;
  proof_url?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface SchoolProduct {
  id: string;
  business_id: string;
  branch_id?: string | null;
  name: string;
  description?: string | null;
  category?: string | null;
  sku?: string | null;
  cost_price: number;
  price: number;
  stock_quantity: number;
  min_stock_alert: number;
  active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SchoolStockMovement {
  id: string;
  business_id: string;
  branch_id?: string | null;
  product_id: string;
  movement_type: 'ENTREE' | 'SORTIE' | 'VENTE' | 'AJUSTEMENT' | 'RETOUR';
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reference_id?: string | null;
  notes?: string | null;
  created_by?: string | null;
  created_at: string;
  
  product?: SchoolProduct;
}

export interface SchoolSale {
  id: string;
  business_id: string;
  branch_id?: string | null;
  receipt_number: string;
  student_id?: string | null;
  customer_name?: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  payment_method: string;
  status: string;
  created_by?: string | null;
  created_at: string;
  
  items?: SchoolSaleItem[];
}

export interface SchoolSaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  created_at: string;
  
  product?: SchoolProduct;
}

export interface SchoolSubject {
  id: string;
  business_id: string;
  name: string;
  class_id?: string | null;
  created_at: string;
  school_subject_classes?: Array<{
    class_id: string;
    school_classes?: { name: string } | null;
  }>;
}

export interface SchoolTeacherAssignment {
  id: string;
  business_id: string;
  branch_id?: string | null;
  teacher_id: string;
  class_id: string;
  subject_id: string;
  pay_mode: 'hourly' | 'monthly';
  hourly_rate: number;
  hours_per_week: number;
  monthly_salary: number;
  currency: 'HTG' | 'USD';
  schedule?: any | null;
  created_at: string;

  // Relations
  school_class?: SchoolClass;
  subject?: SchoolSubject;
}

