VERSION 5.00
Begin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} frmTabelRepere 
   Caption         =   "Tabel Repere"
   ClientHeight    =   6400
   ClientLeft      =   120
   ClientTop       =   465
   ClientWidth     =   7600
   StartUpPosition =   1  'CenterOwner
End
Attribute VB_Name = "frmTabelRepere"
Attribute VB_GlobalNameSpace = False
Attribute VB_Creatable = False
Attribute VB_PredeclaredId = True
Attribute VB_Exposed = False
Option Explicit

Private WithEvents btnAdauga As MSForms.CommandButton
Private WithEvents btnRegen As MSForms.CommandButton
Private WithEvents btnSterge As MSForms.CommandButton
Private WithEvents btnReset As MSForms.CommandButton
Private WithEvents btnApplyHeader As MSForms.CommandButton
Private WithEvents btnInchide As MSForms.CommandButton

Private txtNr As MSForms.TextBox
Private txtClient As MSForms.TextBox
Private txtDenComanda As MSForms.TextBox
Private lstRepere As MSForms.ListBox
Private lblStatus As MSForms.Label
Private uiBuilt As Boolean

Private Sub UserForm_Initialize()
    If Not uiBuilt Then
        BuildUI
        uiBuilt = True
    End If
    LoadHeaderFields
    RefreshLista
End Sub

Private Sub UserForm_QueryClose(Cancel As Integer, CloseMode As Integer)
    gFormLoaded = False
End Sub

Private Sub BuildUI()
    Dim lbl As MSForms.Label
    Const L As Single = 12
    Const W As Single = 340
    
    Me.Caption = "Tabel Repere - CorelDRAW"
    Me.Width = 390
    Me.Height = 440
    
    Set lbl = Me.Controls.Add("Forms.Label.1", "lblTitle", True)
    lbl.Left = L: lbl.Top = 8: lbl.Width = W: lbl.Height = 18
    lbl.Caption = "Header comanda (apare pe fiecare pagina A4)"
    lbl.Font.Bold = True
    
    Set lbl = Me.Controls.Add("Forms.Label.1", "lblNr", True)
    lbl.Left = L: lbl.Top = 30: lbl.Width = 100: lbl.Height = 14
    lbl.Caption = "Nr. comanda"
    
    Set txtNr = Me.Controls.Add("Forms.TextBox.1", "txtNrComanda", True)
    txtNr.Left = L: txtNr.Top = 46: txtNr.Width = 100: txtNr.Height = 22
    
    Set lbl = Me.Controls.Add("Forms.Label.1", "lblCl", True)
    lbl.Left = 120: lbl.Top = 30: lbl.Width = 100: lbl.Height = 14
    lbl.Caption = "Client"
    
    Set txtClient = Me.Controls.Add("Forms.TextBox.1", "txtClient", True)
    txtClient.Left = 120: txtClient.Top = 46: txtClient.Width = 110: txtClient.Height = 22
    
    Set lbl = Me.Controls.Add("Forms.Label.1", "lblDc", True)
    lbl.Left = 240: lbl.Top = 30: lbl.Width = 120: lbl.Height = 14
    lbl.Caption = "Denumire comanda"
    
    Set txtDenComanda = Me.Controls.Add("Forms.TextBox.1", "txtDenComanda", True)
    txtDenComanda.Left = 240: txtDenComanda.Top = 46: txtDenComanda.Width = 120: txtDenComanda.Height = 22
    
    Set btnApplyHeader = Me.Controls.Add("Forms.CommandButton.1", "btnApplyHeader", True)
    btnApplyHeader.Left = L: btnApplyHeader.Top = 74: btnApplyHeader.Width = 348: btnApplyHeader.Height = 24
    btnApplyHeader.Caption = "Actualizeaza header pe tabel"
    
    Set lbl = Me.Controls.Add("Forms.Label.1", "lblHelp", True)
    lbl.Left = L: lbl.Top = 104: lbl.Width = W: lbl.Height = 32
    lbl.Caption = "Selecteaza reperul (forma/grup) denumit Denumire_Material_Cantitate, apoi Adauga reper."
    
    Set btnAdauga = Me.Controls.Add("Forms.CommandButton.1", "btnAdauga", True)
    btnAdauga.Left = L: btnAdauga.Top = 138: btnAdauga.Width = 348: btnAdauga.Height = 32
    btnAdauga.Caption = "Adauga reper"
    btnAdauga.Font.Bold = True
    
    Set lbl = Me.Controls.Add("Forms.Label.1", "lblList", True)
    lbl.Left = L: lbl.Top = 176: lbl.Width = W: lbl.Height = 14
    lbl.Caption = "Repere adaugate"
    
    Set lstRepere = Me.Controls.Add("Forms.ListBox.1", "lstRepere", True)
    lstRepere.Left = L: lstRepere.Top = 192: lstRepere.Width = 348: lstRepere.Height = 120
    
    Set btnSterge = Me.Controls.Add("Forms.CommandButton.1", "btnSterge", True)
    btnSterge.Left = L: btnSterge.Top = 320: btnSterge.Width = 110: btnSterge.Height = 26
    btnSterge.Caption = "Sterge selectat"
    
    Set btnRegen = Me.Controls.Add("Forms.CommandButton.1", "btnRegen", True)
    btnRegen.Left = 130: btnRegen.Top = 320: btnRegen.Width = 110: btnRegen.Height = 26
    btnRegen.Caption = "Regenereaza tabel"
    
    Set btnReset = Me.Controls.Add("Forms.CommandButton.1", "btnReset", True)
    btnReset.Left = 248: btnReset.Top = 320: btnReset.Width = 112: btnReset.Height = 26
    btnReset.Caption = "Reseteaza tot"
    
    Set btnInchide = Me.Controls.Add("Forms.CommandButton.1", "btnInchide", True)
    btnInchide.Left = L: btnInchide.Top = 354: btnInchide.Width = 348: btnInchide.Height = 26
    btnInchide.Caption = "Inchide"
    
    Set lblStatus = Me.Controls.Add("Forms.Label.1", "lblStatus", True)
    lblStatus.Left = L: lblStatus.Top = 384: lblStatus.Width = W: lblStatus.Height = 16
    lblStatus.Caption = ""
End Sub

Private Sub LoadHeaderFields()
    EnsureStoreInitialized
    If Not txtNr Is Nothing Then txtNr.Text = gNrComanda
    If Not txtClient Is Nothing Then txtClient.Text = gClient
    If Not txtDenComanda Is Nothing Then txtDenComanda.Text = gDenumireComanda
End Sub

Public Sub RefreshLista()
    Dim r As ReperItem
    Dim line As String
    
    On Error Resume Next
    If lstRepere Is Nothing Then Exit Sub
    lstRepere.Clear
    EnsureStoreInitialized
    
    For Each r In gRepere
        line = CStr(r.Numar) & " | " & r.Denumire & " | " & r.Material & " | " & r.Cantitate & " | " & r.DimensiuneText()
        lstRepere.AddItem line
    Next r
    
    If Not lblStatus Is Nothing Then
        lblStatus.Caption = "Total repere: " & CStr(gRepere.Count)
    End If
    On Error GoTo 0
End Sub

Private Function SelectedReperNumar() As Long
    Dim s As String
    Dim p As Long
    SelectedReperNumar = 0
    If lstRepere Is Nothing Then Exit Function
    If lstRepere.ListIndex < 0 Then Exit Function
    s = lstRepere.List(lstRepere.ListIndex)
    p = InStr(s, " | ")
    If p > 1 Then SelectedReperNumar = CLng(Val(Left$(s, p - 1)))
End Function

Private Sub btnAdauga_Click()
    ApplyHeaderSilent
    If AddReperFromSelection() Then
        If Not lblStatus Is Nothing Then
            lblStatus.Caption = "Reper adaugat. Total: " & CStr(gRepere.Count)
        End If
    End If
End Sub

Private Sub btnRegen_Click()
    ApplyHeaderSilent
    RegenerateTable
    RefreshLista
End Sub

Private Sub btnSterge_Click()
    DeleteSelectedReper SelectedReperNumar()
End Sub

Private Sub btnReset_Click()
    ResetEverything
    LoadHeaderFields
    RefreshLista
End Sub

Private Sub btnApplyHeader_Click()
    ApplyHeaderFromForm txtNr.Text, txtClient.Text, txtDenComanda.Text
    If Not lblStatus Is Nothing Then lblStatus.Caption = "Header actualizat."
End Sub

Private Sub btnInchide_Click()
    ApplyHeaderSilent
    gFormLoaded = False
    Unload Me
End Sub

Private Sub ApplyHeaderSilent()
    If txtNr Is Nothing Then Exit Sub
    gNrComanda = Trim$(txtNr.Text)
    gClient = Trim$(txtClient.Text)
    gDenumireComanda = Trim$(txtDenComanda.Text)
    SaveStoreToDocument
End Sub
