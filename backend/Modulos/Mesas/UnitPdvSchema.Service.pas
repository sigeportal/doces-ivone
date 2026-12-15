unit UnitPdvSchema.Service;

interface

uses
  System.SysUtils,
  System.DateUtils,
  System.SyncObjs,
  UnitConnection.Model.Interfaces;

type
  TPdvSchemaService = class
  private
    class var FVerificado: Boolean;
    class var FSchemaLock: TCriticalSection;
    class function TabelaExiste(const ANomeTabela: string): Boolean;
    class function ColunaExiste(const ANomeTabela, ANomeColuna: string): Boolean;
    class function ExceptionExiste(const ANome: string): Boolean;
    class function TriggerExiste(const ANome: string): Boolean;
    class function TamanhoColuna(const ANomeTabela, ANomeColuna: string): Integer;
    class procedure ExecDDL(const ASQL: string);
  public
    class procedure GarantirEstrutura;
    class procedure BeginTx(const AQuery: iQuery);
    class procedure CommitTx(const AQuery: iQuery);
    class procedure RollbackTx(const AQuery: iQuery);
    class function NextIdTx(const AQuery: iQuery; const ATabela, ACampo: string): Integer;
    class function IsAllowedColumn(const AColumn: string; const AAllowed: array of string): Boolean;
    class function ParseIsoDate(const AValue: string; out ADate: TDateTime): Boolean;
    class function DateToIsoStr(const ADate: TDateTime): string;
    class function TimeToStrSafe(const ATime: TDateTime): string;
  end;

implementation

uses
  FireDAC.Comp.Client,
  UnitDatabase;

class function TPdvSchemaService.TabelaExiste(const ANomeTabela: string): Boolean;
var
  Query: iQuery;
begin
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT FIRST 1 1 FROM RDB$RELATIONS WHERE UPPER(TRIM(RDB$RELATION_NAME)) = :TABELA');
  Query.AddParam('TABELA', ANomeTabela.Trim.ToUpper);
  Query.Open;
  Result := not Query.DataSet.IsEmpty;
end;

class function TPdvSchemaService.ColunaExiste(const ANomeTabela, ANomeColuna: string): Boolean;
var
  Query: iQuery;
begin
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT FIRST 1 1 FROM RDB$RELATION_FIELDS');
  Query.Add('WHERE UPPER(TRIM(RDB$RELATION_NAME)) = :TABELA');
  Query.Add('  AND UPPER(TRIM(RDB$FIELD_NAME)) = :COLUNA');
  Query.AddParam('TABELA', ANomeTabela.Trim.ToUpper);
  Query.AddParam('COLUNA', ANomeColuna.Trim.ToUpper);
  Query.Open;
  Result := not Query.DataSet.IsEmpty;
end;

class function TPdvSchemaService.ExceptionExiste(const ANome: string): Boolean;
var
  Query: iQuery;
begin
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT FIRST 1 1 FROM RDB$EXCEPTIONS WHERE UPPER(TRIM(RDB$EXCEPTION_NAME)) = :NOME');
  Query.AddParam('NOME', ANome.Trim.ToUpper);
  Query.Open;
  Result := not Query.DataSet.IsEmpty;
end;

class function TPdvSchemaService.TriggerExiste(const ANome: string): Boolean;
var
  Query: iQuery;
begin
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT FIRST 1 1 FROM RDB$TRIGGERS WHERE UPPER(TRIM(RDB$TRIGGER_NAME)) = :NOME');
  Query.AddParam('NOME', ANome.Trim.ToUpper);
  Query.Open;
  Result := not Query.DataSet.IsEmpty;
end;
class function TPdvSchemaService.TamanhoColuna(const ANomeTabela, ANomeColuna: string): Integer;
var
  Query: iQuery;
begin
  Result := 0;
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT F.RDB$CHARACTER_LENGTH AS TAM');
  Query.Add('FROM RDB$RELATION_FIELDS RF');
  Query.Add('JOIN RDB$FIELDS F ON F.RDB$FIELD_NAME = RF.RDB$FIELD_SOURCE');
  Query.Add('WHERE UPPER(TRIM(RF.RDB$RELATION_NAME)) = :TABELA');
  Query.Add('  AND UPPER(TRIM(RF.RDB$FIELD_NAME)) = :COLUNA');
  Query.AddParam('TABELA', ANomeTabela.Trim.ToUpper);
  Query.AddParam('COLUNA', ANomeColuna.Trim.ToUpper);
  Query.Open;
  if not Query.DataSet.IsEmpty then
    Result := Query.DataSet.FieldByName('TAM').AsInteger;
end;

class procedure TPdvSchemaService.ExecDDL(const ASQL: string);
var
  Query: iQuery;
begin
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add(ASQL);
  Query.ExecSQL;
end;

class procedure TPdvSchemaService.GarantirEstrutura;
begin
  FSchemaLock.Enter;
  try
    if FVerificado then
      Exit;

    // Tabela MESAS
    if not TabelaExiste('MESAS') then
    begin
      ExecDDL(
        'CREATE TABLE MESAS (' +
        '  MES_CODIGO INTEGER NOT NULL PRIMARY KEY,' +
        '  MES_NOME VARCHAR(50),' +
        '  MES_ESTADO CHAR(1)' +
        ')'
      );
    end;

    // Tabela PED_PAGAMENTOS
    if not TabelaExiste('PED_PAGAMENTOS') then
    begin
      ExecDDL(
        'CREATE TABLE PED_PAGAMENTOS (' +
        '  PP_CODIGO INTEGER NOT NULL PRIMARY KEY,' +
        '  PP_PED INTEGER NOT NULL,' +
        '  PP_TIPO_PGM INTEGER NOT NULL,' +
        '  PP_VALOR NUMERIC(9,2) NOT NULL,' +
        '  PP_TROCO NUMERIC(9,2)' +
        ')'
      );
    end;

    // Tabela PED_EST_ADICIONAIS
    if not TabelaExiste('PED_EST_ADICIONAIS') then
    begin
      ExecDDL(
        'CREATE TABLE PED_EST_ADICIONAIS (' +
        '  PEA_CODIGO INTEGER NOT NULL PRIMARY KEY,' +
        '  PEA_PE INTEGER REFERENCES PED_EST(PE_CODIGO),' +
        '  PEA_ADI INTEGER REFERENCES ADICIONAIS(ADI_CODIGO),' +
        '  PEA_NOME VARCHAR(50),' +
        '  PEA_QUANTIDADE NUMERIC(9,2),' +
        '  PEA_VALOR NUMERIC(12,4)' +
        ')'
      );
    end;

    // Colunas novas em PEDIDOS e protecao contra contas abertas duplicadas por mesa
    if TabelaExiste('PEDIDOS') then
    begin
      if not ColunaExiste('PEDIDOS', 'PED_MESA') then
        ExecDDL('ALTER TABLE PEDIDOS ADD PED_MESA INTEGER');
      if not ColunaExiste('PEDIDOS', 'PED_ORIGEM') then
        ExecDDL('ALTER TABLE PEDIDOS ADD PED_ORIGEM VARCHAR(20)');
      if not ColunaExiste('PEDIDOS', 'PED_STATUS_FICHA') then
        ExecDDL('ALTER TABLE PEDIDOS ADD PED_STATUS_FICHA CHAR(1)');
      if not ColunaExiste('PEDIDOS', 'PED_DESCONTO') then
        ExecDDL('ALTER TABLE PEDIDOS ADD PED_DESCONTO NUMERIC(9,2)');
      if not ColunaExiste('PEDIDOS', 'PED_PAGO') then
        ExecDDL('ALTER TABLE PEDIDOS ADD PED_PAGO CHAR(1)');

      if ColunaExiste('PEDIDOS', 'PED_MESA') and ColunaExiste('PEDIDOS', 'PED_STATUS_FICHA') then
      begin
        if not ExceptionExiste('EX_MESA_CONTA_DUPLICADA') then
          ExecDDL('CREATE EXCEPTION EX_MESA_CONTA_DUPLICADA ''Mesa ja possui uma conta aberta''');

        if not TriggerExiste('TRG_PED_UNICA_MESA_ABERTA') then
        begin
          ExecDDL(
            'CREATE TRIGGER TRG_PED_UNICA_MESA_ABERTA FOR PEDIDOS ' +
            'ACTIVE BEFORE INSERT OR UPDATE POSITION 0 ' +
            'AS ' +
            'BEGIN ' +
            '  IF (COALESCE(NEW.PED_MESA, 0) > 0 AND COALESCE(NEW.PED_STATUS_FICHA, '''') = ''A'') THEN ' +
            '  BEGIN ' +
            '    IF (EXISTS ( ' +
            '      SELECT 1 FROM PEDIDOS P ' +
            '      WHERE P.PED_MESA = NEW.PED_MESA ' +
            '        AND P.PED_STATUS_FICHA = ''A'' ' +
            '        AND P.PED_CODIGO <> NEW.PED_CODIGO ' +
            '    )) THEN ' +
            '      EXCEPTION EX_MESA_CONTA_DUPLICADA; ' +
            '  END ' +
            'END'
          );
        end;
      end;
    end;

    // Ampliar PE_NOME em PED_EST caso seja menor que 120 caracteres
    if TabelaExiste('PED_EST') and ColunaExiste('PED_EST', 'PE_NOME') then
    begin
      if (TamanhoColuna('PED_EST', 'PE_NOME') > 0) and (TamanhoColuna('PED_EST', 'PE_NOME') < 120) then
      begin
        try
          ExecDDL('ALTER TABLE PED_EST ALTER PE_NOME TYPE VARCHAR(120)');
        except
          // Ignora se houver dependencia em view/trigger
        end;
      end;
    end;

    FVerificado := True;
  finally
    FSchemaLock.Leave;
  end;
end;

class procedure TPdvSchemaService.BeginTx(const AQuery: iQuery);
var
  Conn: TFDCustomConnection;
begin
  if not Assigned(AQuery) then Exit;
  Conn := TFDQuery(AQuery.Query).Connection;
  if Assigned(Conn) and (not Conn.InTransaction) then
    Conn.StartTransaction;
end;

class procedure TPdvSchemaService.CommitTx(const AQuery: iQuery);
var
  Conn: TFDCustomConnection;
begin
  if not Assigned(AQuery) then Exit;
  Conn := TFDQuery(AQuery.Query).Connection;
  if Assigned(Conn) and Conn.InTransaction then
    Conn.Commit;
end;

class procedure TPdvSchemaService.RollbackTx(const AQuery: iQuery);
var
  Conn: TFDCustomConnection;
begin
  if not Assigned(AQuery) then Exit;
  Conn := TFDQuery(AQuery.Query).Connection;
  if Assigned(Conn) and Conn.InTransaction then
    Conn.Rollback;
end;

class function TPdvSchemaService.NextIdTx(const AQuery: iQuery; const ATabela, ACampo: string): Integer;
begin
  AQuery.Clear;
  AQuery.Open('SELECT COALESCE(MAX(' + ACampo + '), 0) + 1 FROM ' + ATabela);
  if AQuery.DataSet.IsEmpty then
    Result := 1
  else
    Result := AQuery.DataSet.Fields[0].AsInteger;
  if Result < 1 then
    Result := 1;
end;

class function TPdvSchemaService.IsAllowedColumn(const AColumn: string; const AAllowed: array of string): Boolean;
var
  S, CleanCol: string;
begin
  Result := False;
  CleanCol := Trim(AColumn);
  if CleanCol.IsEmpty then
    Exit;
  for S in AAllowed do
  begin
    if SameText(CleanCol, S) then
      Exit(True);
  end;
end;

class function TPdvSchemaService.ParseIsoDate(const AValue: string; out ADate: TDateTime): Boolean;
var
  Parts: TArray<string>;
  Y, M, D: Integer;
  Clean: string;
begin
  Result := False;
  ADate := 0;
  Clean := AValue.Trim;
  if Clean.Length >= 10 then
    Clean := Clean.Substring(0, 10);
  Parts := Clean.Split(['-']);
  if Length(Parts) = 3 then
  begin
    if TryStrToInt(Parts[0], Y) and
       TryStrToInt(Parts[1], M) and
       TryStrToInt(Parts[2], D) and
       (Y >= 1900) and (M >= 1) and (M <= 12) and (D >= 1) and (D <= 31) then
    begin
      Result := TryEncodeDate(Word(Y), Word(M), Word(D), ADate);
    end;
  end;
end;

class function TPdvSchemaService.DateToIsoStr(const ADate: TDateTime): string;
begin
  if ADate <= 0 then
    Result := ''
  else
    Result := FormatDateTime('yyyy-mm-dd', ADate);
end;

class function TPdvSchemaService.TimeToStrSafe(const ATime: TDateTime): string;
begin
  if ATime <= 0 then
    Result := ''
  else
    Result := FormatDateTime('hh:nn:ss', ATime);
end;

initialization
  TPdvSchemaService.FSchemaLock := TCriticalSection.Create;

finalization
  TPdvSchemaService.FSchemaLock.Free;

end.
