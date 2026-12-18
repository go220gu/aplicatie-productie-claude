Attribute VB_Name = "modMain"
' Tabel Repere - CorelDRAW 2024 VBA
' Entry points

Option Explicit

Public gRepere As Collection
Public gNrComanda As String
Public gClient As String
Public gDenumireComanda As String
Public gFormLoaded As Boolean

Public Sub ShowTabelRepere()
    On Error GoTo ErrHandler
    
    If ActiveDocument Is Nothing Then
        MsgBox "Deschide un document CorelDRAW inainte de a folosi Tabel Repere.", vbExclamation, "Tabel Repere"
        Exit Sub
    End If
    
    EnsureStoreInitialized
    LoadStoreFromDocument
    
    On Error Resume Next
    Unload frmTabelRepere
    On Error GoTo ErrHandler
    
    frmTabelRepere.Show vbModeless
    gFormLoaded = True
    Exit Sub
    
ErrHandler:
    MsgBox "Eroare la deschiderea formularului: " & Err.Description, vbCritical, "Tabel Repere"
End Sub

Public Sub EnsureStoreInitialized()
    If gRepere Is Nothing Then
        Set gRepere = New Collection
    End If
    If gNrComanda = "" Then gNrComanda = ""
    If gClient = "" Then gClient = ""
    If gDenumireComanda = "" Then gDenumireComanda = ""
End Sub

Public Function NextReperNumber() As Long
    Dim r As ReperItem
    Dim maxN As Long
    maxN = 0
    EnsureStoreInitialized
    For Each r In gRepere
        If r.Numar > maxN Then maxN = r.Numar
    Next r
    NextReperNumber = maxN + 1
End Function

Public Sub RefreshFormList()
    On Error Resume Next
    If gFormLoaded Then
        frmTabelRepere.RefreshLista
    End If
End Sub
