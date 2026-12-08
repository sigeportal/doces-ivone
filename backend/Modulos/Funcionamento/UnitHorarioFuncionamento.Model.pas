unit UnitHorarioFuncionamento.Model;

interface

uses
  System.SysUtils,
{$IFDEF PORTALORM}
  UnitPortalORM.Model;
{$ELSE}
UnitBancoDeDados.Model;
{$ENDIF}

type

  [TRecursoServidor('/horarioFuncionamento')]
  [TNomeTabela('HORARIO_FUNCIONAMENTO', 'HOF_CODIGO')]
  THorarioFuncionamento = class(TTabela)
  private
    FCodigo: Integer;
    FDia: string;
    FInicio: string;
    FFim: string;
    FFuncionaInt: Integer;
    FFunciona: Boolean;
    procedure SetFuncionaInt(const Value: Integer);
  public
    [TCampo('HOF_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
    property Codigo: Integer read FCodigo write FCodigo;
    [TCampo('HOF_DIA', 'VARCHAR(30)')]
    property Dia: string read FDia write FDia;
    [TCampo('HOF_INICIO', 'VARCHAR(30)')]
    property inicio: string read FInicio write FInicio;
    [TCampo('HOF_FIM', 'VARCHAR(30)')]
    property fim: string read FFim write FFim;
    [TCampo('HOF_FUNCIONA', 'INTEGER')]
    property FuncionaInt: Integer read FFuncionaInt write SetFuncionaInt;

  end;

implementation

{ THorarioFuncionamento }

procedure THorarioFuncionamento.SetFuncionaInt(const Value: Integer);
begin
  FFuncionaInt := Value;
  if FFuncionaInt = 1 then
    FFunciona := true
  else
    FFunciona:= false;
end;

end.
